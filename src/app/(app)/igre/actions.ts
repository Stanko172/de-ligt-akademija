'use server';

import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { notify } from '@/lib/push';
import { acceptDuel, closeDuel, createDuel, duelByCode, startSixty, submitSixty, type Kind } from '@/lib/duels';

export type NewDuelState = { error?: string } | undefined;

export async function newDuel(_: NewDuelState, form: FormData): Promise<NewDuelState> {
  const { profile } = await requireMember();
  const kind = (form.get('kind') === 'sezdeset' ? 'sezdeset' : 'penali') as Kind;
  const who = String(form.get('opponent') ?? '');
  const r = await createDuel(profile.id, kind, who && who !== 'link' ? who : null);
  if (r.error || !r.duel) return { error: r.error ?? 'Nije uspjelo.' };
  if (r.duel.opponent) {
    await notify(r.duel.opponent, 'duel', String(r.duel.id), {
      title: `⚔️ ${profile.display_name} te izaziva`,
      body: kind === 'penali' ? '⚽ Penali – 5 pitanja, tko zabije više?' : '⏱ 60 sekundi – tko nabroji više?',
      url: `/igre/${r.duel.id}`,
    });
  }
  redirect(kind === 'penali' ? `/igraj/penali/${r.duel.id}` : `/igraj/60/${r.duel.id}`);
}

export async function acceptByCode(code: string) {
  const { profile } = await requireMember();
  const d = await duelByCode(code);
  if (!d) redirect('/igre');
  const r = await acceptDuel(profile.id, d);
  if (r.error) redirect(`/igre/${d.id}?greska=${encodeURIComponent(r.error)}`);
  redirect(d.kind === 'penali' ? `/igraj/penali/${d.id}` : `/igraj/60/${d.id}`);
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
  redirect(d.kind === 'penali' ? `/igraj/penali/${r.duel.id}` : `/igraj/60/${r.duel.id}`);
}

/** Igra uživo: napravi dvoboj (protivnik je poznat), poziv šalje preglednik preko Realtimea. */
export async function createLiveDuel(kind: Kind, opponent: string): Promise<{ id?: number; error?: string }> {
  const { profile } = await requireMember();
  const r = await createDuel(profile.id, kind, opponent);
  if (r.error || !r.duel) return { error: r.error ?? 'Nije uspjelo.' };
  const { createAdminClient } = await import('@/lib/supabase/admin');
  await createAdminClient().from('duels').update({ live: true }).eq('id', r.duel.id);
  // ako je protivnik izašao iz aplikacije, dobije obavijest (preglednik je ne prikaže ako je aplikacija otvorena)
  await notify(opponent, 'duel', `live-${r.duel.id}`, {
    title: `🔴 ${profile.display_name} te zove uživo`,
    body: `${kind === 'penali' ? '⚽ Penali' : '⏱ 60 sekundi'} – uđi u sljedeće 2 minute`,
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
  return { duelId: d.id as number, from: d.challenger as string, fromName: who?.display_name ?? 'Suigrač', kind: d.kind as 'penali' | 'sezdeset', to: profile.id };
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
