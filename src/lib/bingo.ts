/** Kategorije za Bingo. Redoslijed se NE mijenja (indeks je spremljen u igrama) – nove samo na kraj. */
export const BINGO_CATS: { key: string; label: string; group: 'club' | 'nat' | 'trophy' | 'pos' | 'league' }[] = [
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
  // proširenje (v2) – samo za igrače kojima su podaci dopunjeni (tags_v = 2)
  { key: 'club:din', label: 'Dinamo Zagreb', group: 'club' },
  { key: 'club:haj', label: 'Hajduk', group: 'club' },
  { key: 'club:por', label: 'Porto', group: 'club' },
  { key: 'club:ben', label: 'Benfica', group: 'club' },
  { key: 'club:rom', label: 'Roma', group: 'club' },
  { key: 'club:laz', label: 'Lazio', group: 'club' },
  { key: 'club:nap', label: 'Napoli', group: 'club' },
  { key: 'club:val', label: 'Valencia', group: 'club' },
  { key: 'club:sev', label: 'Sevilla', group: 'club' },
  { key: 'club:tot', label: 'Tottenham', group: 'club' },
  { key: 'club:s04', label: 'Schalke', group: 'club' },
  { key: 'club:mon', label: 'Monaco', group: 'club' },
  { key: 'club:om', label: 'Marseille', group: 'club' },
  { key: 'club:gal', label: 'Galatasaray', group: 'club' },
  { key: 'club:fen', label: 'Fenerbahçe', group: 'club' },
  { key: 'club:fio', label: 'Fiorentina', group: 'club' },
  { key: 'club:par', label: 'Parma', group: 'club' },
  { key: 'club:wol', label: 'Wolfsburg', group: 'club' },
  { key: 'club:lev', label: 'Leverkusen', group: 'club' },
  { key: 'club:psv', label: 'PSV', group: 'club' },
  { key: 'lg:en', label: 'Igrao u Premier ligi', group: 'league' },
  { key: 'lg:es', label: 'Igrao u La Ligi', group: 'league' },
  { key: 'lg:it', label: 'Igrao u Serie A', group: 'league' },
  { key: 'lg:de', label: 'Igrao u Bundesligi', group: 'league' },
  { key: 'lg:fr', label: 'Igrao u Ligue 1', group: 'league' },
  { key: 'lg:hr', label: 'Igrao u HNL-u', group: 'league' },
  { key: 'lg:tr', label: 'Igrao u Turskoj', group: 'league' },
  { key: 'lg:ru', label: 'Igrao u Rusiji', group: 'league' },
  { key: 'lg:us', label: 'Igrao u SAD-u / Kanadi', group: 'league' },
  { key: 'lg:as', label: 'Igrao u Aziji', group: 'league' },
  { key: 'lg:pt', label: 'Igrao u Portugalu', group: 'league' },
  { key: 'lg:nl', label: 'Igrao u Nizozemskoj', group: 'league' },
];

/** Ključevi koji vrijede samo za igrače s dopunjenim podacima (stari zapisi ih nemaju pa ne smiju biti na ploči s njima). */
export const BINGO_V2 = new Set(BINGO_CATS.slice(BINGO_CATS.findIndex((c) => c.key === 'club:din')).map((c) => c.key));
export const BINGO_CELLS = 16;
export const BINGO_DECK = 22;
export const BINGO_MS = 20000;

/** Oznake igrača: spremljene kao tags, ili iz čitljivog oblika {nat, clubs, trophies, pos} (kad ga Claude upiše izravno). */
export function bingoTags(p?: Record<string, unknown>): string[] {
  if (!p) return [];
  if (Array.isArray(p.tags)) return p.tags as string[];
  const arr = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).toLowerCase().trim()) : []);
  const pos = String(p.pos ?? '').toLowerCase().trim();
  return [p.nat ? `nat:${String(p.nat).toLowerCase().trim()}` : '', ...arr(p.clubs).map((c) => `club:${c}`), ...arr(p.leagues).map((l) => `lg:${l}`), ...arr(p.trophies), pos === 'gk' || pos === 'def' ? pos : ''].filter(Boolean);
}

/** Igrač ima dopunjene podatke (svi klubovi s proširenog popisa i lige). */
export const bingoV2 = (p?: Record<string, unknown>) => !!p && (p.v === 2 || (!Array.isArray(p.tags) && Array.isArray(p.leagues)));
