import { notFound, redirect } from 'next/navigation';
import { LiveBar } from '@/components/LiveBar';
import { PlayFlow } from '@/components/PlayFlow';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireMember } from '@/lib/auth';
import { duelPlays, getDuel } from '@/lib/duels';
import { answerDuel, openDuel } from '../../actions';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Penali({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ uzivo?: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || d.kind !== 'penali' || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  const mine = (await duelPlays(id)).find((p) => p.user_id === profile.id);
  const sudden = d.status === 'sudden';
  const live = !!d.live && (await searchParams).uzivo === '1';
  if (d.live && !live && !mine) redirect(`/igraj/uzivo/${id}`);
  const other = d.challenger === profile.id ? d.opponent : d.challenger;
  const oppName = live && other ? (await createAdminClient().from('profiles').select('display_name').eq('id', other).maybeSingle()).data?.display_name ?? 'Protivnik' : '';
  return (
    <PlayFlow
      title={sudden ? 'Raspucavanje' : 'Penali'}
      style="penalty"
      open={openDuel.bind(null, id)}
      answer={answerDuel.bind(null, id)}
      doneHref={`/igre/${id}`}
      doneLabel="Rezultat dvoboja"
      exitHref={`/igre/${id}`}
      aside={live ? <LiveBar duelId={id} opponent={oppName} total={sudden ? (d.sudden_ids?.length ?? 5) : (d.question_ids?.length ?? 5)} /> : undefined}
      fresh={sudden ? !(mine?.sudden?.length) && !mine?.q_started_at : live ? false : !mine}
      intro={
        sudden
          ? { eyebrow: '⚽ Raspucavanje', title: 'Neriješeno. Idemo na raspucavanje!', rules: ['Ista pitanja kao protivnik, najviše 5.', 'Čim u istoj seriji jedan zabije, a drugi promaši – gotovo.'], cta: 'Na bijelu točku' }
          : { eyebrow: '⚽ Penali', title: '5 pitanja. Točan odgovor je gol.', rules: ['Protivnik puca ista pitanja – rezultat vidiš kad oboje odigrate.', 'Svaki penal ima svoj sat.', 'Neriješeno ide na raspucavanje.'], cta: 'Na bijelu točku' }
      }
    />
  );
}
