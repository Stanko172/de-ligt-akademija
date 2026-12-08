import { notFound } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { getDuel } from '@/lib/duels';
import { SixtyFlow } from './SixtyFlow';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Sezdeset({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || d.kind !== 'sezdeset' || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  return <SixtyFlow duelId={id} />;
}
