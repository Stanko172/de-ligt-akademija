import Link from 'next/link';
import { Tabs } from '@/components/Tabs';
import { Avatar } from '@/components/ui';
import { ratingTier } from '@/lib/rating';

export type RatingRowData = { id: string; display_name: string; duel_rating: number; duel_games: number; team?: string | null };

function Row({ r, rank, me, showTeam }: { r: RatingRowData; rank: number | null; me: boolean; showTeam?: boolean }) {
  const played = r.duel_games > 0;
  const t = ratingTier(r.duel_rating);
  const inner = (
    <>
      <span className={`w-7 text-center text-[14px] font-bold tabular-nums ${rank != null && rank <= 3 ? 'text-text' : 'text-muted'}`}>
        {rank == null ? '–' : rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}.`}
      </span>
      <Avatar name={r.display_name} size={30} />
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate text-[15px] font-semibold">{r.display_name}{me && <span className="ml-1.5 text-[12px] font-normal text-muted">(ti)</span>}</span>
        <span className="truncate text-[12px] text-muted">{played ? `${t.icon} ${t.name} · ${r.duel_games} ${r.duel_games === 1 ? 'dvoboj' : 'dvoboja'}` : 'još nije igrao'}{showTeam && r.team ? ` · ${r.team}` : ''}</span>
      </span>
      <span className={`h-display text-[18px] tabular-nums ${played ? '' : 'text-muted'}`}>{played ? r.duel_rating : '—'}</span>
    </>
  );
  const cls = `flex min-h-[56px] items-center gap-3 px-4 py-2 ${me ? 'bg-red/8' : ''}`;
  return <li>{me || showTeam ? <div className={cls}>{inner}</div> : <Link href={`/ekipa/igrac/${r.id}`} className={`${cls} text-text transition-colors hover:bg-surface-2/60`}>{inner}</Link>}</li>;
}

/** Ljestvica rejtinga: svi članovi ekipe ili svi igrači aplikacije (top 50 + tvoje mjesto). */
export function RatingBoard({ meId, team, global, myGlobalRank, totalRated }: {
  meId: string; team: RatingRowData[]; global: RatingRowData[]; myGlobalRank: number | null; totalRated: number;
}) {
  const teamSorted = [...team].sort((a, b) => Number(b.duel_games > 0) - Number(a.duel_games > 0) || b.duel_rating - a.duel_rating || a.display_name.localeCompare(b.display_name));
  let rank = 0;
  const teamRanked = teamSorted.map((r) => ({ r, rank: r.duel_games > 0 ? ++rank : null }));
  const me = global.find((g) => g.id === meId);
  const meInTop = !!me;
  const mine = team.find((t) => t.id === meId);

  const teamPanel = (
    <div className="card overflow-hidden p-0">
      <ol className="divide-y divide-line">{teamRanked.map(({ r, rank }) => <Row key={r.id} r={r} rank={rank} me={r.id === meId} />)}</ol>
    </div>
  );
  const globalPanel = global.length ? (
    <div className="flex flex-col gap-2">
      <div className="card overflow-hidden p-0">
        <ol className="divide-y divide-line">
          {global.map((r, i) => <Row key={r.id} r={r} rank={i + 1} me={r.id === meId} showTeam />)}
          {!meInTop && mine && myGlobalRank != null && <Row r={{ ...mine, team: null }} rank={myGlobalRank} me showTeam />}
        </ol>
      </div>
      <p className="px-1 text-[12px] text-muted">{totalRated} {totalRated === 1 ? 'igrač ima' : 'igrača ima'} rejting{global.length < totalRated ? ` · prikazano najboljih ${global.length}` : ''}.</p>
    </div>
  ) : (
    <p className="card text-[14px] text-muted">Još nitko nema rejting. Prvi odigrani dvoboj otvara ljestvicu.</p>
  );

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">⚔️ Rejting igrača</h2>
      <Tabs label="Ljestvica rejtinga" tabs={[{ id: 'r-ekipa', label: 'Moja ekipa', panel: teamPanel }, { id: 'r-svi', label: 'Svi igrači', panel: globalPanel }]} />
      <p className="px-1 text-[12px] text-muted">Svaki igrač ima svoj rejting. Pobjeda nad jačim donosi više, poraz od slabijeg više oduzima. Svi kreću od 1000.</p>
    </section>
  );
}
