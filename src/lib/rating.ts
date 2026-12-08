/** Rejting dvoboja (Elo). Pobjeda nad jačim donosi puno, poraz od jačeg malo; novi igrači se brže pomiču. */
export const START_RATING = 1000;
export const PROVISIONAL_GAMES = 10;
/** Protiv istog protivnika rejting broje samo prva 2 dvoboja dnevno (da nema namještanja). */
export const RATED_PER_PAIR_PER_DAY = 2;

export function expected(ra: number, rb: number) {
  return 1 / (1 + 10 ** ((rb - ra) / 400));
}

/** result: 1 = A pobijedio, 0.5 = neriješeno, 0 = B pobijedio. Vraća promjene za A i B (cijeli brojevi). */
export function eloDeltas(ra: number, rb: number, gamesA: number, gamesB: number, result: 1 | 0.5 | 0) {
  const k = (g: number) => (g < PROVISIONAL_GAMES ? 40 : 24);
  const ea = expected(ra, rb);
  const da = Math.round(k(gamesA) * (result - ea));
  const db = Math.round(k(gamesB) * (1 - result - (1 - ea)));
  return { da, db };
}

export function ratingTier(r: number) {
  if (r >= 1400) return { name: 'Majstor', icon: '🏆' };
  if (r >= 1200) return { name: 'Odličan', icon: '🥇' };
  if (r >= 1050) return { name: 'Jak', icon: '🥈' };
  if (r >= 950) return { name: 'Solidan', icon: '🥉' };
  return { name: 'U usponu', icon: '📈' };
}
