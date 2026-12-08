import 'server-only';
import { cache } from 'react';
import { GAMES, type GameId } from './games';
import { createAdminClient } from './supabase/admin';

export type GameStat = { best: number | null; played: number; wins: number; losses: number };
export type GameBoard = { game: GameId; metric: 'rekord' | 'pobjede'; rows: { user_id: string; value: number }[] };

/** Rezultati po igri za zadane igrače: osobni rekord (solo), broj odigranih te pobjede/porazi u dvobojima. */
export const gameStats = cache(async (userIds: string[]) => {
  const out = new Map<string, Map<GameId, GameStat>>();
  for (const u of userIds) out.set(u, new Map(GAMES.map((g) => [g.id, { best: null, played: 0, wins: 0, losses: 0 }])));
  if (!userIds.length) return out;
  const db = createAdminClient();
  const [{ data: runs }, { data: sixty }, { data: duels }] = await Promise.all([
    db.from('solo_runs').select('user_id,game,score').in('user_id', userIds).is('duel_id', null).not('finished_at', 'is', null).limit(10000),
    db.from('duel_plays').select('user_id,score,duels!inner(solo)').in('user_id', userIds).eq('duels.solo', true).not('finished_at', 'is', null).limit(5000),
    db.from('duels').select('kind,challenger,opponent,winner').eq('status', 'done').eq('solo', false).or(`challenger.in.(${userIds.join(',')}),opponent.in.(${userIds.join(',')})`).limit(10000),
  ]);
  const bump = (u: string, g: string, score: number) => {
    const s = out.get(u)?.get(g as GameId);
    if (!s) return;
    s.played++;
    s.best = Math.max(s.best ?? 0, score);
  };
  for (const r of runs ?? []) bump(r.user_id, r.game, r.score);
  for (const r of sixty ?? []) bump(r.user_id, 'sezdeset', r.score);
  for (const d of duels ?? []) {
    for (const u of [d.challenger, d.opponent]) {
      const s = u ? out.get(u)?.get(d.kind as GameId) : null;
      if (!s || !d.winner) continue;
      if (d.winner === u) s.wins++;
      else s.losses++;
    }
  }
  return out;
});

/** Ljestvica ekipe po igri: rekord (igre koje se igraju solo) ili pobjede (Penali). */
export function boards(stats: Map<string, Map<GameId, GameStat>>): GameBoard[] {
  return GAMES.map((g) => {
    const metric = g.solo ? ('rekord' as const) : ('pobjede' as const);
    const rows = [...stats.entries()]
      .map(([user_id, m]) => ({ user_id, value: metric === 'rekord' ? m.get(g.id)?.best ?? -1 : m.get(g.id)?.wins ?? 0 }))
      .filter((r) => (metric === 'rekord' ? r.value >= 0 : r.value > 0))
      .sort((a, b) => b.value - a.value);
    return { game: g.id, metric, rows };
  });
}
