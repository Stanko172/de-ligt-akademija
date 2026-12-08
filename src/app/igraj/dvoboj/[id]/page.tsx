import { notFound, redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { getDuel, isRunKind } from '@/lib/duels';
import { startSolo } from '@/lib/solo';

export const dynamic = 'force-dynamic';

/** Dvoboj u "run" igri: napravi (ili nađi) svoj run s istim sadržajem kao protivnik i otvori ga. */
export default async function Dvoboj({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ uzivo?: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || !isRunKind(d.kind) || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  const live = !!d.live && (await searchParams).uzivo === '1';
  if (d.status === 'done' || d.status === 'declined') redirect(`/igre/${id}`);
  if (d.live && !live && !d.live_start_at) redirect(`/igraj/uzivo/${id}`);
  const r = await startSolo(profile.id, profile.team_id, d.kind, { id, question_ids: d.question_ids ?? [] });
  if (r.error || !r.id) redirect(`/igre/${id}?greska=${encodeURIComponent(r.error ?? 'Nije uspjelo.')}`);
  redirect(`/igraj/solo/${r.id}${live ? '?uzivo=1' : ''}`);
}
