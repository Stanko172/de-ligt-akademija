'use server';

import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { notify } from '@/lib/push';
import { acceptDuel, AI_GAMES_PER_DAY, aiGamesToday, closeDuel, createDuel, duelByCode, KIND_LABEL, playHref, startSixty, submitSixty, type Kind } from '@/lib/duels';
import { gameMeta } from '@/lib/games';
import { askJson, MODELS } from '@/lib/ai';
import { createAdminClient } from '@/lib/supabase/admin';

export type NewDuelState = { error?: string } | undefined;

export async function newDuel(_: NewDuelState, form: FormData): Promise<NewDuelState> {
  const { profile } = await requireMember();
  const kind = String(form.get('kind') ?? '') as Kind;
  if (!gameMeta(kind)?.duel) return { error: 'Nepoznata igra.' };
  const who = String(form.get('opponent') ?? '');
  const taskId = Number(form.get('task')) || undefined;
  const r = await createDuel(profile.id, kind, who && who !== 'link' ? who : null, { taskId });
  if (r.error || !r.duel) return { error: r.error ?? 'Nije uspjelo.' };
  if (r.duel.opponent) {
    await notify(r.duel.opponent, 'duel', String(r.duel.id), {
      title: `⚔️ ${profile.display_name} te izaziva`,
      body: `${gameMeta(kind)?.icon ?? ''} ${KIND_LABEL[kind]} – ${gameMeta(kind)?.desc ?? ''}`,
      url: `/igre/${r.duel.id}`,
    });
  }
  redirect(playHref(kind, r.duel.id) + (kind === 'sezdeset' && taskId ? '?kreni=1' : ''));
}

/** Igraj sam: run-igre kroz solo motor, 60 sekundi kao "solo dvoboj" (bez protivnika). */
export async function playSolo(_: NewDuelState, form: FormData): Promise<NewDuelState> {
  const { profile } = await requireMember();
  const game = String(form.get('kind') ?? '');
  if (!gameMeta(game)?.solo) return { error: 'Nepoznata igra.' };
  if (game === 'sezdeset') {
    const taskId = Number(form.get('task')) || undefined;
    const r = await createDuel(profile.id, 'sezdeset', null, { taskId, solo: true });
    if (r.error || !r.duel) return { error: r.error ?? 'Nije uspjelo.' };
    redirect(`/igraj/60/${r.duel.id}${taskId ? '?kreni=1' : ''}`);
  }
  if (game === 'lanac') {
    const { chainGamesToday, CHAIN_PER_DAY } = await import('@/lib/minigames');
    if ((await chainGamesToday(profile.id)) >= CHAIN_PER_DAY) return { error: `Danas si već odigrao ${CHAIN_PER_DAY} Lanaca (AI provjere). Nove sutra.` };
  }
  const { startSolo, isSoloGame } = await import('@/lib/solo');
  if (!isSoloGame(game)) return { error: 'Nepoznata igra.' };
  const r = await startSolo(profile.id, profile.team_id, game);
  if (r.error || !r.id) return { error: r.error ?? 'Nije uspjelo.' };
  redirect(`/igraj/solo/${r.id}`);
}

type Topic = { id: number; prompt: string; example: string | null };

/** 3 nasumične teme za 60 sekundi (bez onih koje si nedavno imao). */
export async function sixtyTopics(): Promise<{ topics: Topic[]; left: number; customLeft: number }> {
  const { profile } = await requireMember();
  const admin = createAdminClient();
  const [{ data: tasks }, { data: recent }, used, custom] = await Promise.all([
    admin.from('game_tasks').select('id,prompt,example').eq('status', 'active').neq('source', 'custom'),
    admin.from('duels').select('task_id').eq('kind', 'sezdeset').or(`challenger.eq.${profile.id},opponent.eq.${profile.id}`).order('created_at', { ascending: false }).limit(30),
    aiGamesToday(profile.id),
    customToday(profile.id),
  ]);
  const seen = new Set((recent ?? []).map((r) => r.task_id));
  const fresh = (tasks ?? []).filter((t) => !seen.has(t.id));
  const pool = (fresh.length >= 3 ? fresh : tasks ?? []).sort(() => Math.random() - 0.5);
  return { topics: pool.slice(0, 3) as Topic[], left: AI_GAMES_PER_DAY - used, customLeft: CUSTOM_PER_DAY - custom };
}

const CUSTOM_PER_DAY = 5;
async function customToday(userId: string) {
  const since = new Date(Date.now() - 24 * 3600000).toISOString();
  const { count } = await createAdminClient().from('game_tasks').select('id', { count: 'exact', head: true }).eq('created_by', userId).gte('created_at', since);
  return count ?? 0;
}

const TOPIC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ok', 'prompt', 'example', 'reason'],
  properties: {
    ok: { type: 'boolean' },
    prompt: { type: 'string' },
    example: { type: 'string' },
    reason: { type: 'string' },
  },
};

/** Vlastita tema: AI provjeri je li jasna, provjerljiva i ima li dovoljno odgovora; po potrebi je preciznije napiše. */
export async function checkTopic(text: string): Promise<{ task?: Topic; error?: string }> {
  const { profile } = await requireMember();
  const t = text.trim().replace(/\s+/g, ' ').slice(0, 140);
  if (t.length < 6) return { error: 'Napiši temu malo opširnije.' };
  if ((await customToday(profile.id)) >= CUSTOM_PER_DAY) return { error: `Danas si već zadao ${CUSTOM_PER_DAY} svojih tema. Odaberi jednu od ponuđenih.` };
  const admin = createAdminClient();
  const { data: same } = await admin.from('game_tasks').select('id,prompt,example').ilike('prompt', t).eq('status', 'active').limit(1).maybeSingle();
  if (same) return { task: same as Topic };
  try {
    const r = await askJson<{ ok: boolean; prompt: string; example: string; reason: string }>({
      model: MODELS.extract,
      maxTokens: 600,
      schema: TOPIC_SCHEMA,
      system: `Ti si urednik nogometnog kviza. Igrač je predložio temu za igru „60 sekundi”: u minuti treba nabrojati što više pojmova koji pripadaju temi, a AI sudac poslije provjerava svaki pojam.
Odobri temu (ok=true) samo ako:
- je o nogometu,
- je provjerljiva činjenicama (ne mišljenje: „najbolji”, „najljepši”, „precijenjeni” → odbij),
- ima barem 8 točnih odgovora, a idealno 15–80,
- je jasna: ako je nejasna (razdoblje, liga, „igrao” = barem jedna službena utakmica…), preciziraj je.
Ako se tema mijenja s vremenom (npr. „trenutni igrači”), napiši je za trajno stanje ili dodaj „zaključno s 2025.”.
prompt: konačna formulacija teme na hrvatskom (kratko, kao naslov, bez upitnika).
example: jedan točan primjer (npr. „npr. Wolfsburg”).
reason: ako odbijaš, jedna kratka rečenica zašto i prijedlog kako bi prošla; ako odobravaš, prazno.`,
      content: `Predložena tema: ${t}`,
    });
    if (!r.ok || !r.prompt) return { error: r.reason || 'Ova tema nije prikladna za 60 sekundi.' };
    const { data, error } = await admin.from('game_tasks').insert({ prompt: r.prompt.slice(0, 160), example: r.example ? r.example.slice(0, 80) : null, difficulty: 3, status: 'active', created_by: profile.id, source: 'custom' }).select('id,prompt,example').single();
    if (error || !data) return { error: 'Tema se nije spremila. Probaj ponovno.' };
    return { task: data as Topic };
  } catch {
    return { error: 'Provjera teme trenutno ne radi. Odaberi jednu od ponuđenih.' };
  }
}

export async function acceptByCode(code: string) {
  const { profile } = await requireMember();
  const d = await duelByCode(code);
  if (!d) redirect('/igre');
  const r = await acceptDuel(profile.id, d);
  if (r.error) redirect(`/igre/${d.id}?greska=${encodeURIComponent(r.error)}`);
  redirect(playHref(d.kind, d.id));
}

export async function sixtyStart(duelId: number) {
  const { profile } = await requireMember();
  return startSixty(profile.id, duelId);
}

export async function sixtySubmit(duelId: number, items: string[]) {
  const { profile } = await requireMember();
  const r = await submitSixty(profile.id, duelId, items.map(String));
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/', 'layout');
  return r;
}

/** Revanš: ista igra, isti protivnik, nova pitanja. */
export async function rematch(duelId: number) {
  const { profile } = await requireMember();
  const { getDuel } = await import('@/lib/duels');
  const d = await getDuel(duelId);
  if (!d || (d.challenger !== profile.id && d.opponent !== profile.id)) redirect('/igre');
  const other = d.challenger === profile.id ? d.opponent : d.challenger;
  const r = await createDuel(profile.id, d.kind, other);
  if (r.error || !r.duel) redirect(`/igre/${duelId}?greska=${encodeURIComponent(r.error ?? 'Nije uspjelo.')}`);
  redirect(playHref(d.kind, r.duel.id));
}

/** Igra uživo: napravi dvoboj (protivnik je poznat), poziv šalje preglednik preko Realtimea. */
export async function createLiveDuel(kind: Kind, opponent: string, taskId?: number): Promise<{ id?: number; error?: string }> {
  const { profile } = await requireMember();
  if (!gameMeta(kind)?.duel) return { error: 'Nepoznata igra.' };
  const r = await createDuel(profile.id, kind, opponent, { taskId: Number(taskId) || undefined });
  if (r.error || !r.duel) return { error: r.error ?? 'Nije uspjelo.' };
  const { createAdminClient } = await import('@/lib/supabase/admin');
  await createAdminClient().from('duels').update({ live: true }).eq('id', r.duel.id);
  // ako je protivnik izašao iz aplikacije, dobije obavijest (preglednik je ne prikaže ako je aplikacija otvorena)
  await notify(opponent, 'duel', `live-${r.duel.id}`, {
    title: `🔴 ${profile.display_name} te zove uživo`,
    body: `${gameMeta(kind)?.icon} ${KIND_LABEL[kind]} – uđi u sljedeće 2 minute`,
    url: `/igraj/uzivo/${r.duel.id}`,
  });
  return { id: r.duel.id };
}

/** Domaćin pokreće igru: zajedničko vrijeme starta za oba igrača (za 4 sekunde). */
export async function startLive(duelId: number): Promise<{ at?: string }> {
  const { profile } = await requireMember();
  const { getDuel } = await import('@/lib/duels');
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const d = await getDuel(duelId);
  if (!d || !d.live || (d.challenger !== profile.id && d.opponent !== profile.id)) return {};
  if (d.live_start_at) return { at: d.live_start_at };
  const at = new Date(Date.now() + 4000).toISOString();
  const { data } = await createAdminClient().from('duels').update({ live_start_at: at }).eq('id', duelId).is('live_start_at', null).select('live_start_at').maybeSingle();
  return { at: data?.live_start_at ?? (await getDuel(duelId))?.live_start_at ?? at };
}

/** Protivnik nije došao: igra se nastavlja bez čekanja (kao običan izazov). */
export async function liveToAsync(duelId: number) {
  const { profile } = await requireMember();
  const { createAdminClient } = await import('@/lib/supabase/admin');
  await createAdminClient().from('duels').update({ live: false }).eq('id', duelId).or(`challenger.eq.${profile.id},opponent.eq.${profile.id}`);
}

/** Živi poziv koji me čeka (zadnje 2 minute, još nije krenuo, nisam ga igrao). */
export async function pendingLiveInvite() {
  const { profile } = await requireMember();
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const admin = createAdminClient();
  const since = new Date(Date.now() - 120000).toISOString();
  const { data: d } = await admin.from('duels').select('id,kind,challenger').eq('opponent', profile.id).eq('live', true).is('live_start_at', null).gte('created_at', since).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!d) return null;
  const [{ data: played }, { data: who }] = await Promise.all([
    admin.from('duel_plays').select('user_id').eq('duel_id', d.id).eq('user_id', profile.id).maybeSingle(),
    admin.from('profiles').select('display_name').eq('id', d.challenger).maybeSingle(),
  ]);
  if (played) return null;
  return { duelId: d.id as number, from: d.challenger as string, fromName: who?.display_name ?? 'Suigrač', kind: d.kind as string, to: profile.id };
}

/** Povuci svoj izazov ili odbij tuđi. */
export async function closeDuelAction(duelId: number) {
  const { profile } = await requireMember();
  await closeDuel(profile.id, duelId);
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/igre');
  revalidatePath('/');
  redirect('/igre');
}
