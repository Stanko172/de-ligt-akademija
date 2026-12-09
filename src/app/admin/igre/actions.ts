'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { CONTENT, isContentGame, keyOf, parseImport, DIFF_LABEL, type ContentGame } from '@/lib/game-content';
import { createAdminClient } from '@/lib/supabase/admin';

export type ImportResult = { ok?: string; error?: string; bad?: { i: number; why: string }[]; dup?: number[] };

async function existingKeys(game: ContentGame) {
  const { data } = await createAdminClient().from('game_items').select('payload').eq('game', game).limit(5000);
  return new Set((data ?? []).map((r) => keyOf(game, r.payload as Record<string, unknown>)).filter(Boolean));
}

function done(game: string) {
  revalidatePath('/admin/igre');
  revalidatePath(`/admin/igre/${game}`);
  revalidatePath('/admin/ai-igre');
  revalidatePath('/admin', 'layout');
}

/** Uvoz zalijepljenog JSON-a (iz Claude chata). Provjera je ista kao u pregledu. */
export async function importItems(game: string, text: string, publish: boolean): Promise<ImportResult> {
  await requireAdmin();
  if (!isContentGame(game)) return { error: 'Nepoznata igra.' };
  const r = parseImport(game, text, await existingKeys(game));
  if ('error' in r) return { error: r.error };
  if (!r.ok.length) return { error: 'Nema novih ispravnih zapisa.', bad: r.bad, dup: r.dup };
  const rows = r.ok.map((x) => ({ game, payload: x.payload, difficulty: x.difficulty, status: publish ? 'active' : 'draft', source: 'claude' }));
  const { error } = await createAdminClient().from('game_items').insert(rows);
  if (error) return { error: `Spremanje nije uspjelo: ${error.message}` };
  done(game);
  return { ok: `Uvezeno ${rows.length}${publish ? ' i objavljeno' : ' kao skice'}.`, bad: r.bad, dup: r.dup };
}

/** AI ovdje u adminu generira nove zapise; spremaju se kao skice za pregled. */
export async function generateItems(game: string, count: number, diff: number, theme: string): Promise<ImportResult> {
  await requireAdmin();
  if (!isContentGame(game)) return { error: 'Nepoznata igra.' };
  const { askJson, MODELS } = await import('@/lib/ai');
  const { claudeBrief } = await import('@/lib/game-content');
  const admin = createAdminClient();
  const { data: rows } = await admin.from('game_items').select('payload').eq('game', game).limit(5000);
  const spec = CONTENT[game];
  const existing = (rows ?? []).map((r) => spec.preview(r.payload as Record<string, unknown>).title);
  const n = Math.min(25, Math.max(1, Math.round(count) || 10));
  try {
    const out = await askJson<{ items: unknown[] }>({
      model: MODELS.extract,
      maxTokens: 12000,
      thinking: 'on',
      schema: { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items: spec.schema } } },
      system: 'Ti si urednik nogometnog kviza. Pišeš samo činjenično točan sadržaj; ono u što nisi siguran izostaviš.',
      content: claudeBrief(game, { count: n, diff: diff >= 1 && diff <= 3 ? diff : undefined, theme: theme.trim().slice(0, 120) || undefined, existing }).replace('Vrati SAMO JSON niz zapisa, bez ikakvog drugog teksta.', 'Vrati zapise u polju "items".'),
    });
    const r = parseImport(game, JSON.stringify(out.items ?? []), await existingKeys(game));
    if ('error' in r) return { error: r.error };
    if (!r.ok.length) return { error: 'AI nije vratio nijedan novi ispravan zapis.', bad: r.bad, dup: r.dup };
    await admin.from('game_items').insert(r.ok.map((x) => ({ game, payload: x.payload, difficulty: x.difficulty, status: 'draft', source: 'ai' })));
    done(game);
    return { ok: `AI je dodao ${r.ok.length} skica${diff ? ` (${DIFF_LABEL[diff]})` : ''}. Pregledaj ih i objavi.`, bad: r.bad, dup: r.dup };
  } catch (e) {
    return { error: `AI nije uspio: ${e instanceof Error ? e.message : 'greška'}` };
  }
}

export async function setItemStatus(game: string, ids: number[], status: 'active' | 'archived' | 'draft') {
  await requireAdmin();
  if (!ids.length) return;
  const db = createAdminClient();
  let list = ids.slice(0, 1000);
  // Bingo igrač ide u igru tek s podacima provjerenima iz izvora (Wikipedija + Wikidata ili admin prihvatio)
  if (status === 'active') {
    const { data } = await db.from('game_items').select('id,game,payload').in('id', list);
    list = (data ?? []).filter((r) => r.game !== 'bingo' || (r.payload as { v?: number }).v === 2).map((r) => r.id as number);
    if (!list.length) return;
  }
  await db.from('game_items').update({ status }).in('id', list);
  done(game);
}

export async function setItemDifficulty(game: string, id: number, difficulty: number) {
  await requireAdmin();
  if (![1, 2, 3].includes(difficulty)) return;
  const db = createAdminClient();
  // ručna oznaka mijenja i početnu težinu, dok je igrači nisu dovoljno „izmjerili”
  const { data } = await db.from('game_items').select('rating_n').eq('id', id).maybeSingle();
  const patch: Record<string, unknown> = { difficulty };
  if ((data?.rating_n ?? 0) < 8) patch.rating = 950 + (difficulty - 2) * 150 + (difficulty === 3 ? 100 : 0);
  await db.from('game_items').update(patch).eq('id', id);
  done(game);
}

/** Skice koje ne želiš – briše ih (samo skice; objavljeno se arhivira, jer ga igre možda koriste). */
export async function deleteDrafts(game: string, ids: number[]) {
  await requireAdmin();
  if (!ids.length) return;
  await createAdminClient().from('game_items').delete().in('id', ids.slice(0, 1000)).eq('status', 'draft');
  done(game);
}

/** Jedna serija AI procjene težine (gumb u adminu poziva dok ne ostane ništa). */
export async function calibrateStep(): Promise<{ done: number; left: { questions: number; items: number }; error?: string }> {
  await requireAdmin();
  const { calibrateBatch, pendingCalibration } = await import('@/lib/calibrate');
  try {
    const r = await calibrateBatch();
    const left = await pendingCalibration();
    if (!r.done) { revalidatePath('/admin/igre'); revalidatePath('/admin/pitanja'); }
    return { done: r.done, left };
  } catch (e) {
    return { done: 0, left: await pendingCalibration(), error: e instanceof Error ? e.message : 'greška' };
  }
}

export async function verifyBingoStep(): Promise<{ done: number; ok: number; review: number; left: number; error?: string }> {
  await requireAdmin();
  const { verifyBingoBatch } = await import('@/lib/calibrate');
  try {
    const r = await verifyBingoBatch();
    if (!r.left) done('bingo');
    return r;
  } catch (e) {
    return { done: 0, ok: 0, review: 0, left: -1, error: e instanceof Error ? e.message : 'greška' };
  }
}

/** Pregled: prihvati podatke s Wikipedije (kad se Wikidata ne slaže ili je nema). */
export async function acceptWiki(id: number) {
  await requireAdmin();
  const db = createAdminClient();
  const { data } = await db.from('game_items').select('payload').eq('id', id).maybeSingle();
  const pl = (data?.payload ?? {}) as { name?: string; review?: { tags?: string[] | null; title?: string | null } };
  const tags = pl.review?.tags;
  if (!tags?.some((t) => t.startsWith('nat:'))) return;
  const keep = Object.fromEntries(Object.entries(pl).filter(([k]) => k === 'expect_nat' || k === 'wiki_title'));
  // admin je pregledao i prihvatio – igrač ide u igru
  await db.from('game_items').update({ payload: { name: pl.name, title: pl.review?.title ?? null, tags, v: 2, checked_at: new Date().toISOString(), accepted: 'admin', ...keep }, status: 'active' }).eq('id', id);
  done('bingo');
}

/** Ponovno provjeri (npr. nakon što se Wikipedija ispravi). */
export async function recheckPlayer(id: number) {
  await requireAdmin();
  const db = createAdminClient();
  const { data } = await db.from('game_items').select('payload').eq('id', id).maybeSingle();
  const { review: _r, checked_at: _c, ...rest } = (data?.payload ?? {}) as Record<string, unknown>;
  void _r; void _c;
  await db.from('game_items').update({ payload: rest }).eq('id', id);
  const { verifyBingoBatch } = await import('@/lib/calibrate');
  await verifyBingoBatch();
  done('bingo');
}

/** Prekidač: dnevna AI procjena težine novog sadržaja (cron u 18 h). */
export async function toggleAutoCalibrate(on: boolean) {
  await requireAdmin();
  const { setAutoCalibrate } = await import('@/lib/settings');
  await setAutoCalibrate(on);
  revalidatePath('/admin/ai-igre');
  return on;
}
