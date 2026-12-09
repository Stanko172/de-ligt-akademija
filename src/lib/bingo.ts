/** Kategorije za Bingo. Redoslijed se NE mijenja (indeks je spremljen u igrama) – nove samo na kraj. */
export const BINGO_CATS: { key: string; label: string; group: 'club' | 'nat' | 'trophy' | 'pos' }[] = [
  { key: 'club:rma', label: 'Real Madrid', group: 'club' },
  { key: 'club:bar', label: 'Barcelona', group: 'club' },
  { key: 'club:bay', label: 'Bayern', group: 'club' },
  { key: 'club:juv', label: 'Juventus', group: 'club' },
  { key: 'club:mil', label: 'Milan', group: 'club' },
  { key: 'club:int', label: 'Inter', group: 'club' },
  { key: 'club:mun', label: 'Man United', group: 'club' },
  { key: 'club:che', label: 'Chelsea', group: 'club' },
  { key: 'club:liv', label: 'Liverpool', group: 'club' },
  { key: 'club:ars', label: 'Arsenal', group: 'club' },
  { key: 'club:psg', label: 'PSG', group: 'club' },
  { key: 'club:atm', label: 'Atlético', group: 'club' },
  { key: 'club:bvb', label: 'Dortmund', group: 'club' },
  { key: 'club:mci', label: 'Man City', group: 'club' },
  { key: 'club:aja', label: 'Ajax', group: 'club' },
  { key: 'nat:hr', label: 'Hrvatska', group: 'nat' },
  { key: 'nat:br', label: 'Brazil', group: 'nat' },
  { key: 'nat:ar', label: 'Argentina', group: 'nat' },
  { key: 'nat:fr', label: 'Francuska', group: 'nat' },
  { key: 'nat:es', label: 'Španjolska', group: 'nat' },
  { key: 'nat:de', label: 'Njemačka', group: 'nat' },
  { key: 'nat:it', label: 'Italija', group: 'nat' },
  { key: 'nat:en', label: 'Engleska', group: 'nat' },
  { key: 'nat:pt', label: 'Portugal', group: 'nat' },
  { key: 'nat:nl', label: 'Nizozemska', group: 'nat' },
  { key: 'ucl', label: 'Osvajač LP / Kupa prvaka', group: 'trophy' },
  { key: 'wc', label: 'Svjetski prvak', group: 'trophy' },
  { key: 'euro', label: 'Europski prvak', group: 'trophy' },
  { key: 'ballon', label: 'Zlatna lopta', group: 'trophy' },
  { key: 'el', label: 'Osvajač Kupa UEFA / EL', group: 'trophy' },
  { key: 'gk', label: 'Vratar', group: 'pos' },
  { key: 'def', label: 'Branič', group: 'pos' },
];
export const BINGO_CELLS = 16;
export const BINGO_DECK = 22;
export const BINGO_MS = 20000;

/** Oznake igrača: spremljene kao tags, ili iz čitljivog oblika {nat, clubs, trophies, pos} (kad ga Claude upiše izravno). */
export function bingoTags(p?: Record<string, unknown>): string[] {
  if (!p) return [];
  if (Array.isArray(p.tags)) return p.tags as string[];
  const arr = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).toLowerCase().trim()) : []);
  const pos = String(p.pos ?? '').toLowerCase().trim();
  return [p.nat ? `nat:${String(p.nat).toLowerCase().trim()}` : '', ...arr(p.clubs).map((c) => `club:${c}`), ...arr(p.trophies), pos === 'gk' || pos === 'def' ? pos : ''].filter(Boolean);
}
