'use server';

import { redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { acceptDuel, createDuel, duelByCode, startSixty, submitSixty, type Kind } from '@/lib/duels';

export type NewDuelState = { error?: string } | undefined;

export async function newDuel(_: NewDuelState, form: FormData): Promise<NewDuelState> {
  const { profile } = await requireMember();
  const kind = (form.get('kind') === 'sezdeset' ? 'sezdeset' : 'penali') as Kind;
  const who = String(form.get('opponent') ?? '');
  const r = await createDuel(profile.id, kind, who && who !== 'link' ? who : null);
  if (r.error || !r.duel) return { error: r.error ?? 'Nije uspjelo.' };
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
  return submitSixty(profile.id, duelId, items.map(String));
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
