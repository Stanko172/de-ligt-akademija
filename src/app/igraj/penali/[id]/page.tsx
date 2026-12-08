import { notFound } from 'next/navigation';
import { PlayFlow } from '@/components/PlayFlow';
import { requireMember } from '@/lib/auth';
import { duelPlays, getDuel } from '@/lib/duels';
import { answerDuel, openDuel } from '../../actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Penali({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || d.kind !== 'penali' || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  const mine = (await duelPlays(id)).find((p) => p.user_id === profile.id);
  const sudden = d.status === 'sudden';
  return (
    <PlayFlow
      title={sudden ? 'Raspucavanje' : 'Penali'}
      style="penalty"
      open={openDuel.bind(null, id)}
      answer={answerDuel.bind(null, id)}
      doneHref={`/igre/${id}`}
      doneLabel="Rezultat dvoboja"
      exitHref={`/igre/${id}`}
      fresh={sudden ? !(mine?.sudden?.length) && !mine?.q_started_at : !mine}
      intro={
        sudden
          ? { eyebrow: '⚽ Raspucavanje', title: 'Neriješeno. Idemo na raspucavanje!', rules: ['5 pitanja, isto kao i protivnik.', 'Pobjeđuje tko prvi zabije kad drugi promaši.'], cta: 'Na bijelu točku' }
          : { eyebrow: '⚽ Penali', title: '5 pitanja. Točan odgovor je gol.', rules: ['Protivnik puca ista pitanja – rezultat vidiš kad oboje odigrate.', 'Svaki penal ima svoj sat.', 'Neriješeno ide na raspucavanje.'], cta: 'Na bijelu točku' }
      }
    />
  );
}
