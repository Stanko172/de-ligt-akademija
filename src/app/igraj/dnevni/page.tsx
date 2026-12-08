import { redirect } from 'next/navigation';
import { PlayFlow } from '@/components/PlayFlow';
import { requireMember } from '@/lib/auth';
import { DAILY_COUNT, myPlay } from '@/lib/daily-quiz';
import { answerDaily, openDaily } from '../actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function DnevniKviz() {
  const { profile } = await requireMember();
  const play = await myPlay(profile.id);
  if (play?.finished_at) redirect('/kviz');
  return (
    <PlayFlow
      title="Dnevni kviz"
      open={openDaily}
      answer={answerDaily}
      doneHref="/kviz"
      doneLabel="Pogledaj ljestvicu"
      exitHref="/kviz"
      fresh={!play}
      intro={{
        eyebrow: 'Dnevni kviz',
        title: `${DAILY_COUNT} pitanja. Jedan pokušaj.`,
        rules: [
          'Isti kviz igra cijela ekipa – rezultate ostalih vidiš kad završiš.',
          'Svako pitanje ima svoj sat. Brži točan odgovor nosi do 150 bodova.',
          'Kad kreneš, nema pauze: zatvaranje aplikacije ne zaustavlja sat.',
        ],
        cta: 'Kreni',
      }}
    />
  );
}
