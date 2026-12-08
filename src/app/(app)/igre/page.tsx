import Link from 'next/link';
import { RatingBoard, type RatingRowData } from '@/components/RatingBoard';
import { Tabs } from '@/components/Tabs';
import { Avatar, EmptyState } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { ratingTier } from '@/lib/rating';
import { AI_GAMES_PER_DAY, aiGamesToday, EXPIRE_MS, myDuels } from '@/lib/duels';
import { createAdminClient } from '@/lib/supabase/admin';
import { teamMembers } from '@/lib/teams';
import { soloRecords } from '@/lib/solo';
import { startSoloGame } from '@/app/igraj/solo/actions';
import { NotifyPrompt } from '@/components/NotifyPrompt';
import { closeDuelAction } from './actions';
import { GamePicker } from './GamePicker';

export const dynamic = 'force-dynamic';

const KIND = { penali: { label: 'Penali', icon: '⚽' }, sezdeset: { label: '60 sekundi', icon: '⏱' } } as const;

function expiresIn(created: string) {
  const left = Math.max(0, Math.ceil((new Date(created).getTime() + EXPIRE_MS - Date.now()) / 86400000));
  return left <= 1 ? 'istječe danas' : `istječe za ${left} d`;
}

export default async function Igre({ searchParams }: { searchParams: Promise<{ greska?: string }> }) {
  const { profile } = await requireMember();
  const { greska } = await searchParams;
  const [duels, members, used, records, { data: ratings }] = await Promise.all([
    myDuels(profile.id),
    teamMembers(profile.team_id),
    aiGamesToday(profile.id),
    soloRecords(profile.id, profile.team_id),
    profile.team_id ? createAdminClient().from('profiles').select('id,display_name,duel_rating,duel_games').eq('team_id', profile.team_id) : Promise.resolve({ data: [] as { id: string; display_name: string; duel_rating: number; duel_games: number }[] }),
  ]);
  const admin = createAdminClient();
  const myRating = profile.duel_rating ?? 1000;
  const [{ data: top }, { count: above }, { count: totalRated }] = await Promise.all([
    admin.from('profiles').select('id,display_name,duel_rating,duel_games,team:teams!profiles_team_id_fkey(name)').gt('duel_games', 0).order('duel_rating', { ascending: false }).limit(50),
    admin.from('profiles').select('id', { count: 'exact', head: true }).gt('duel_games', 0).gt('duel_rating', myRating),
    admin.from('profiles').select('id', { count: 'exact', head: true }).gt('duel_games', 0),
  ]);
  const globalTop: RatingRowData[] = (top ?? []).map((r) => ({ id: r.id, display_name: r.display_name, duel_rating: r.duel_rating, duel_games: r.duel_games, team: (r.team as { name?: string } | null)?.name ?? null }));
  const myGlobalRank = (profile.duel_games ?? 0) > 0 ? (above ?? 0) + 1 : null;
  const memberName = new Map(members.map((m) => [m.id, m.display_name]));
  const others = members.filter((m) => m.id !== profile.id);
  const otherIds = [...new Set(duels.map((d) => d.other).filter(Boolean))] as string[];
  const { data: people } = otherIds.length ? await createAdminClient().from('profiles').select('id,display_name').in('id', otherIds) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const nm = (id: string | null) => (id ? name.get(id) ?? '?' : 'Bilo tko');
  const rating = profile.duel_rating ?? 1000;
  const tier = ratingTier(rating);

  const myTurn = duels.filter((d) => d.myTurn);
  const waiting = duels.filter((d) => !d.myTurn && d.status !== 'done' && d.status !== 'declined');
  const done = duels.filter((d) => d.status === 'done').slice(0, 30);
  const wins = duels.filter((d) => d.status === 'done' && d.winner === profile.id).length;
  const losses = duels.filter((d) => d.status === 'done' && d.winner && d.winner !== profile.id).length;
  const draws = duels.filter((d) => d.status === 'done' && !d.winner).length;

  const h2h = new Map<string, { w: number; l: number; d: number }>();
  for (const d of duels.filter((x) => x.status === 'done' && x.other)) {
    const r = h2h.get(d.other!) ?? { w: 0, l: 0, d: 0 };
    if (!d.winner) r.d++;
    else if (d.winner === profile.id) r.w++;
    else r.l++;
    h2h.set(d.other!, r);
  }

  const Duel = ({ d, emphasis }: { d: (typeof duels)[number]; emphasis?: boolean }) => {
    const result = d.status === 'done' ? (!d.winner ? 'draw' : d.winner === profile.id ? 'win' : 'loss') : null;
    const status =
      d.status === 'done' ? (result === 'win' ? 'Pobjeda' : result === 'loss' ? 'Poraz' : 'Neriješeno')
        : d.status === 'sudden' ? (d.myTurn ? 'Raspucavanje – tvoj red' : 'Raspucavanje – čeka se protivnik')
          : d.myTurn ? (d.myDone ? 'Tvoj red' : 'Tvoj red – izazvan si')
            : d.other ? `Čeka se ${nm(d.other)}` : 'Pošalji link nekome';
    const tone = result === 'win' ? 'bg-ok/15 text-ok' : result === 'loss' ? 'bg-red/15 text-red-text' : d.myTurn ? 'bg-red text-white' : 'bg-surface-2 text-muted';
    return (
      <li>
        <Link href={d.myTurn ? (d.kind === 'penali' ? `/igraj/penali/${d.id}` : `/igraj/60/${d.id}`) : `/igre/${d.id}`} className={`card card-link flex flex-col gap-3 p-4 text-text ${emphasis ? 'border border-red/40' : ''}`}>
          <span className="flex items-center justify-between gap-2 text-[12px] font-semibold text-muted">
            <span>{KIND[d.kind].icon} {KIND[d.kind].label}</span>
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${tone}`}>{status}</span>
          </span>
          <span className="flex items-center gap-3">
            <Avatar name={profile.display_name} size={36} />
            <span className="h-display min-w-[56px] text-center text-[24px] tabular-nums">
              {d.myScore ?? '–'}<span className="mx-1 text-muted">:</span>{d.status === 'done' || (d.myDone && d.theirDone) ? d.theirScore ?? '–' : '?'}
            </span>
            {d.other ? <Avatar name={nm(d.other)} size={36} /> : <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-2">🔗</span>}
            <span className="min-w-0 flex-1 truncate text-right text-[15px] font-semibold">{nm(d.other)}</span>
          </span>
        </Link>
        {d.closable && (
          <form action={closeDuelAction.bind(null, d.id)} className="-mt-1 flex justify-end px-2">
            <button className="min-h-9 px-2 text-[13px] text-muted underline hover:text-text">{d.challenger === profile.id ? 'Povuci izazov' : 'Odbij izazov'}</button>
          </form>
        )}
      </li>
    );
  };

  /** Kompaktan red za popise koji mogu narasti (čekanje, odigrano). */
  const Row = ({ d }: { d: (typeof duels)[number] }) => {
    const result = d.status === 'done' ? (!d.winner ? 'draw' : d.winner === profile.id ? 'win' : 'loss') : null;
    const chip = result === 'win' ? ['P', 'bg-ok/15 text-ok'] : result === 'loss' ? ['I', 'bg-red/15 text-red-text'] : result === 'draw' ? ['N', 'bg-surface-2 text-muted'] : null;
    return (
      <li>
        <Link href={`/igre/${d.id}`} className="flex min-h-[56px] items-center gap-3 px-4 py-2.5 text-text transition-colors hover:bg-surface-2/60">
          <span aria-hidden className="w-5 text-center text-[16px]">{KIND[d.kind].icon}</span>
          {d.other ? <Avatar name={nm(d.other)} size={30} /> : <span aria-hidden className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-surface-2 text-[13px]">🔗</span>}
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-[15px] font-semibold">{nm(d.other)}</span>
            {!result && <span className="truncate text-[12px] text-muted">{d.other ? 'još nije odigrao' : 'link još nitko nije otvorio'} · {expiresIn(d.created_at)}</span>}
          </span>
          <span className="h-display text-[17px] tabular-nums">{d.myScore ?? '–'}<span className="mx-0.5 text-muted">:</span>{result ? d.theirScore ?? '–' : '?'}</span>
          {chip && <span aria-label={result === 'win' ? 'pobjeda' : result === 'loss' ? 'poraz' : 'neriješeno'} className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${chip[1]}`}>{chip[0]}</span>}
        </Link>
      </li>
    );
  };
  const List = ({ items, show }: { items: (typeof duels)[number][]; show: number }) => (
    <div className="card overflow-hidden p-0">
      <ul className="divide-y divide-line">{items.slice(0, show).map((d) => <Row key={d.id} d={d} />)}</ul>
      {items.length > show && (
        <details className="group border-t border-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center text-[13px] font-semibold text-muted hover:text-text [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Prikaži još {items.length - show}</span><span className="hidden group-open:inline">Sakrij</span>
          </summary>
          <ul className="divide-y divide-line border-t border-line">{items.slice(show).map((d) => <Row key={d.id} d={d} />)}</ul>
        </details>
      )}
    </div>
  );

  return (
    <div className="stagger flex flex-col gap-7">
      {greska && <p role="alert" className="card border border-warn/30 text-[15px] text-warn">{greska}</p>}
      <header className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="h-display text-[28px] leading-tight">Igre</h1>
          <p className="text-[14px] text-muted">1 na 1 s ekipom ili bilo kim preko linka</p>
        </div>
        <span className="flex shrink-0 flex-col items-end rounded-[14px] bg-surface px-3 py-1.5 leading-tight" title={`${tier.name} · rejting dvoboja`}>
          <span className="h-display text-[18px] tabular-nums">⚔️ {rating}</span>
          <span className="text-[11px] text-muted">
            {(profile.duel_games ?? 0) < 1 ? 'rejting · kreće od 1000' : <>{tier.icon} {tier.name} · <span className="text-ok">{wins}</span>–<span className="text-red-text">{losses}</span>{draws ? `–${draws}` : ''}</>}
          </span>
        </span>
      </header>

      {myTurn.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-red-text">
            <span aria-hidden className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-red" /></span>
            Na tebi je red · {myTurn.length}
          </h2>
          <ul className="flex flex-col gap-2.5">{myTurn.slice(0, 3).map((d) => <Duel key={d.id} d={d} emphasis />)}</ul>
          {myTurn.length > 3 && (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-[14px] border border-line text-[13px] font-semibold text-muted hover:text-text [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Još {myTurn.length - 3} izazova čeka tebe</span><span className="hidden group-open:inline">Sakrij</span>
              </summary>
              <ul className="mt-2.5 flex flex-col gap-2.5">{myTurn.slice(3).map((d) => <Duel key={d.id} d={d} emphasis />)}</ul>
            </details>
          )}
        </section>
      )}







      <Tabs
        label="Igre"
        tabs={[
          {
            id: 'igraj',
            label: 'Igraj',
            panel: (
              <div className="flex flex-col gap-7">
      <section className="flex flex-col gap-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Nova igra</h2>
        <GamePicker members={others} sixtyLeft={AI_GAMES_PER_DAY - used} me={{ id: profile.id, name: profile.display_name }} />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Solo · obori rekord</h2>
        <ul className="card flex flex-col divide-y divide-line p-0">
          {([
            { g: 'prezivljavanje', icon: '🔥', title: 'Preživljavanje', hint: 'Pitanja dok ne promašiš', unit: 'zaredom' },
            { g: 'karijera', icon: '🔎', title: 'Pogodi karijeru', hint: 'Igrač po klubovima', unit: 'bodova' },
            { g: 'toplista', icon: '📋', title: 'Imenuj postavu', hint: '11 igrača u 2 minute', unit: 'od 11' },
          ] as const).map((x) => {
            const r = records[x.g];
            const leader = r.team && r.team.user_id !== profile.id ? r.team : null;
            return (
              <li key={x.g}>
                <form action={startSoloGame.bind(null, x.g)}>
                  <button className="flex min-h-[72px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-surface-2/60 active:bg-surface-2">
                    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-surface-2 text-[22px]">{x.icon}</span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[16px] font-semibold leading-tight">{x.title}</span>
                      <span className="truncate text-[12px] text-muted">{leader ? `Rekord ekipe ${leader.score} · ${memberName.get(leader.user_id) ?? '?'}` : x.hint}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end leading-tight">
                      {r.played ? (
                        <>
                          <span className="h-display text-[20px] tabular-nums">{r.mine}</span>
                          <span className="text-[11px] text-muted">tvoj rekord</span>
                        </>
                      ) : (
                        <span className="rounded-full bg-red/15 px-2.5 py-1 text-[12px] font-bold text-red-text">Igraj</span>
                      )}
                    </span>
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>
              </div>
            ),
          },
          {
            id: 'izazovi',
            label: <>Izazovi{waiting.length ? <span className="ml-1.5 rounded-full bg-surface-2 px-1.5 text-[11px] tabular-nums">{waiting.length}</span> : null}</>,
            panel: (
              <div className="flex flex-col gap-7">
      {(waiting.length > 0 || myTurn.length > 0) && <NotifyPrompt id="duel" title="Javiti ti kad protivnik odigra?" text="Obavijest kad te netko izazove ili kad dvoboj završi." kinds={['duel', 'result']} />}
      {waiting.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Čeka se protivnik · {waiting.length}</h2>
          <List items={waiting} show={3} />
        </section>
      )}
      {done.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Odigrano</h2>
          <List items={done} show={5} />
        </section>
      )}
                {!waiting.length && !done.length && <EmptyState title="Još nema izazova" text="Izazovi nekoga iz ekipe na kartici Igraj – ovdje vidiš što čeka i rezultate." />}
              </div>
            ),
          },
          {
            id: 'ljestvica',
            label: 'Ljestvica',
            panel: (
              <div className="flex flex-col gap-7">
      <RatingBoard meId={profile.id} team={(ratings ?? []) as RatingRowData[]} global={globalTop} myGlobalRank={myGlobalRank} totalRated={totalRated ?? 0} />
      {h2h.size > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Međusobni omjer</h2>
          <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {[...h2h.entries()].sort((a, b) => b[1].w + b[1].l + b[1].d - (a[1].w + a[1].l + a[1].d)).map(([id, r]) => (
              <div key={id} className="card flex min-w-[140px] shrink-0 flex-col items-center gap-2 p-4 text-center">
                <Avatar name={nm(id)} size={40} />
                <span className="line-clamp-1 text-[13px] font-semibold">{nm(id)}</span>
                <span className="h-display text-[22px] tabular-nums"><span className={r.w >= r.l ? 'text-ok' : ''}>{r.w}</span><span className="text-muted"> : </span><span className={r.l > r.w ? 'text-red-text' : ''}>{r.l}</span></span>
                {r.d > 0 && <span className="text-[11px] text-muted">{r.d} neriješeno</span>}
              </div>
            ))}
          </div>
        </section>
      )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
