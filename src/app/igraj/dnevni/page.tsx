import { redirect } from 'next/navigation';
import { PlayFlow } from '@/components/PlayFlow';
import { requireMember } from '@/lib/auth';
import { myPlay } from '@/lib/daily-quiz';
import { answerDaily, openDaily } from '../actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function DnevniKviz() {
  const { profile } = await requireMember();
  const play = await myPlay(profile.id);
  if (play?.finished_at) redirect('/kviz');
  return <PlayFlow title="Dnevni kviz" open={openDaily} answer={answerDaily} doneHref="/kviz?gotovo=1" exitHref="/kviz" />;
}
