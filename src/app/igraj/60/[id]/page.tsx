import { notFound, redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { duelPlays, getDuel } from '@/lib/duels';
import { SixtyFlow } from './SixtyFlow';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Sezdeset({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ uzivo?: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || d.kind !== 'sezdeset' || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  if (d.live && (await searchParams).uzivo !== '1' && !(await duelPlays(id)).some((p) => p.user_id === profile.id)) redirect(`/igraj/uzivo/${id}`);
  return <SixtyFlow duelId={id} autoStart={!!d.live && (await searchParams).uzivo === '1'} />;
}
