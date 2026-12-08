// XP (iskustvo): nagrada za sve što radiš u aplikaciji. Odvojeno od bodova lige,
// koja ostaje samo za dnevni kviz (isti uvjeti za sve).

export const LEVELS = [
  { min: 0, name: 'Junior', icon: '🌱' },
  { min: 200, name: 'Rezerva', icon: '🪑' },
  { min: 600, name: 'Prvotimac', icon: '👕' },
  { min: 1500, name: 'Zvijezda kluba', icon: '⭐' },
  { min: 3000, name: 'Reprezentativac', icon: '🏟️' },
  { min: 6000, name: 'Legenda', icon: '👑' },
] as const;

export function levelOf(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].min) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] ?? null;
  return {
    index: i,
    ...cur,
    next,
    progress: next ? (xp - cur.min) / (next.min - cur.min) : 1,
    toNext: next ? next.min - xp : 0,
  };
}

/** Izvori XP-a: koliko donose i dnevni strop (da se bodovi ne "farmaju"). */
export const XP = {
  daily_quiz: { cap: 200, label: 'Dnevni kviz' },
  daily_streak: { cap: 50, label: 'Niz dana' },
  training: { cap: 40, label: 'Trening' },
  duel_play: { cap: 50, label: 'Odigran dvoboj' },
  duel_win: { cap: 150, label: 'Pobjeda u dvoboju' },
  solo_play: { cap: 30, label: 'Solo igra' },
  solo_record: { cap: 75, label: 'Osobni rekord' },
  team_quiz_play: { cap: 100, label: 'Kviz ekipe' },
  quiz_author: { cap: 50, label: 'Netko je igrao tvoj kviz' },
  quiz_like: { cap: 30, label: '👍 na tvoj kviz' },
} as const;

export type XpSource = keyof typeof XP;
