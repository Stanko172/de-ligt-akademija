import { notFound, redirect } from 'next/navigation';
import { PlayFlow } from '@/components/PlayFlow';
import { requireMember } from '@/lib/auth';
import { getTeamQuiz } from '@/lib/team-quiz';
import { answerTeamQuiz, openTeamQuiz } from '../../actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function IgrajKvizEkipe({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const { quiz } = await getTeamQuiz(id);
  if (!quiz || quiz.team_id !== profile.team_id || quiz.status !== 'published') notFound();
  if (quiz.created_by === profile.id) redirect(`/kviz/ekipa/${id}`);
  return <PlayFlow title={quiz.title.length > 22 ? 'Kviz ekipe' : quiz.title} open={openTeamQuiz.bind(null, id)} answer={answerTeamQuiz.bind(null, id)} doneHref={`/kviz/ekipa/${id}`} exitHref={`/kviz/ekipa/${id}`} />;
}
