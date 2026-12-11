import { notFound } from 'next/navigation';
import { LiveBar } from '@/components/LiveBar';
import { PlayFlow } from '@/components/PlayFlow';
import { getDuel } from '@/lib/duels';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireMember } from '@/lib/auth';
import { getRun } from '@/lib/solo';
import { survivalAnswer, survivalOpen } from '../actions';
import { CareerGame } from './CareerGame';
import { LineupGame } from './LineupGame';
import { Bingo, ChainGame, Connections, HigherLower, OddOneOut, OrderGame } from './MiniGames';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Solo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ uzivo?: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const run = await getRun(id, profile.id);
  if (!run) notFound();
  const live = (await searchParams).uzivo === '1';
  const back = run.duel_id ? `/igre/${run.duel_id}` : '/igre';
  // igra uživo kreće odmah, bez uvoda (odbrojavanje je bilo u predvorju)
  const fresh = !live && run.current_index === 0 && !run.q_started_at && !run.finished_at;
  // dvoboj uživo: protivnikov rezultat cijelo vrijeme na ekranu
  let opp: string | null = null;
  if (live && run.duel_id) {
    const d = await getDuel(run.duel_id);
    const other = d && (d.challenger === profile.id ? d.opponent : d.challenger);
    if (d?.live && other) {
      const { data: o } = await createAdminClient().from('profiles').select('display_name').eq('id', other).maybeSingle();
      opp = o?.display_name ?? 'Protivnik';
    }
  }
  const bar = opp && run.duel_id ? <LiveBar duelId={run.duel_id} opponent={opp} floating /> : null;
  const game = (() => {
    if (run.game === 'karijera') return <CareerGame runId={id} back={back} />;
    if (run.game === 'toplista') return <LineupGame runId={id} back={back} />;
    if (run.game === 'visanize') return <HigherLower runId={id} back={back} fresh={fresh} />;
    if (run.game === 'redoslijed') return <OrderGame runId={id} back={back} fresh={fresh} />;
    if (run.game === 'uljez') return <OddOneOut runId={id} back={back} fresh={fresh} />;
    if (run.game === 'lanac') return <ChainGame runId={id} back={back} fresh={fresh} />;
    if (run.game === 'bingo') return <Bingo runId={id} back={back} fresh={fresh} />;
    if (run.game === 'veze') return <Connections runId={id} back={back} fresh={fresh} />;
    return null;
  })();
  if (game) return <>{game}{bar}</>;
  if (bar) return (
    <PlayFlow
      title="Preživljavanje"
      style="survival"
      open={survivalOpen.bind(null, id)}
      answer={survivalAnswer.bind(null, id)}
      doneHref={back}
      doneLabel="Rezultat dvoboja"
      exitHref={back}
      fresh={false}
      aside={<LiveBar duelId={run.duel_id!} opponent={opp!} />}
    />
  );
  return (
    <PlayFlow
      title="Preživljavanje"
      style="survival"
      open={survivalOpen.bind(null, id)}
      answer={survivalAnswer.bind(null, id)}
      doneHref={back}
      doneLabel={run.duel_id ? 'Rezultat dvoboja' : 'Natrag na igre'}
      exitHref={back}
      fresh={fresh}
      intro={{ eyebrow: '🔥 Preživljavanje', title: 'Do prvog promašaja.', rules: ['Pitanja su sve teža.', 'Jedan krivi odgovor ili isteklo vrijeme – kraj.', run.duel_id ? 'Protivnik dobiva ista pitanja – dalje dogurani pobjeđuje.' : 'Obori svoj rekord i rekord ekipe.'], cta: 'Kreni' }}
    />
  );
}
