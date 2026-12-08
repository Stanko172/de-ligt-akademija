import { notFound } from 'next/navigation';
import { PlayFlow } from '@/components/PlayFlow';
import { requireMember } from '@/lib/auth';
import { getDuel } from '@/lib/duels';
import { answerDuel, openDuel } from '../../actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Penali({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || d.kind !== 'penali' || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  return <PlayFlow title={d.status === 'sudden' ? 'Raspucavanje' : 'Penali'} style="penalty" open={openDuel.bind(null, id)} answer={answerDuel.bind(null, id)} doneHref={`/igre/${id}`} exitHref={`/igre/${id}`} />;
}
