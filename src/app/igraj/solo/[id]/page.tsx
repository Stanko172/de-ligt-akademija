import { notFound } from 'next/navigation';
import { PlayFlow } from '@/components/PlayFlow';
import { requireMember } from '@/lib/auth';
import { getRun } from '@/lib/solo';
import { survivalAnswer, survivalOpen } from '../actions';
import { CareerGame } from './CareerGame';
import { LineupGame } from './LineupGame';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Solo({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const run = await getRun(id, profile.id);
  if (!run) notFound();
  if (run.game === 'karijera') return <CareerGame runId={id} />;
  if (run.game === 'toplista') return <LineupGame runId={id} />;
  return (
    <PlayFlow
      title="Preživljavanje"
      style="survival"
      open={survivalOpen.bind(null, id)}
      answer={survivalAnswer.bind(null, id)}
      doneHref="/igre"
      doneLabel="Natrag na igre"
      exitHref="/igre"
      fresh={run.current_index === 0 && !run.q_started_at}
      intro={{ eyebrow: '🔥 Preživljavanje', title: 'Do prvog promašaja.', rules: ['Pitanja su sve teža.', 'Jedan krivi odgovor ili isteklo vrijeme – kraj.', 'Obori svoj rekord i rekord ekipe.'], cta: 'Kreni' }}
    />
  );
}
