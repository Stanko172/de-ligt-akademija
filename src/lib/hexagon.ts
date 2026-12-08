/** "Šesterokut" kao u PES-u: 6 ocjena 40–99 iz stvarnih odgovora + ukupna ocjena (OVR). */
export const HEX_AXES = [
  { key: 'DOM', label: 'Domaće', topics: ['Domaći nogomet'] },
  { key: 'REP', label: 'Reprezentacija', topics: ['Reprezentacije', 'SP/EP'] },
  { key: 'EUR', label: 'Europa', topics: ['Europska natjecanja'] },
  { key: 'LIG', label: 'Strane lige', topics: ['Europske lige', 'Ostale lige'] },
  { key: 'POV', label: 'Povijest', topics: ['Povijest'] },
  { key: 'BRZ', label: 'Brzina', topics: [] },
] as const;

export type HexValue = { key: string; label: string; value: number | null; seen: number };
export type TopicStat = { topic: string; seen: number; mastery: number };

const MIN_SEEN = 3;
const MIN_FAST = 5;
const scale = (frac: number) => Math.round(40 + 59 * Math.max(0, Math.min(1, frac)));

/**
 * stats: savladanost po temama (0–1); correctPoints: bodovi točnih odgovora u dnevnom kvizu (100–150,
 * iznad 100 je bonus za brzinu). Premalo odgovora = null (prikazuje se kao "?").
 */
export function hexFromStats(stats: TopicStat[], correctPoints: number[]): { axes: HexValue[]; ovr: number | null } {
  const axes = HEX_AXES.map((a) => {
    if (a.key === 'BRZ') {
      const n = correctPoints.length;
      const frac = n ? correctPoints.reduce((s, p) => s + Math.max(0, p - 100) / 50, 0) / n : 0;
      return { key: a.key, label: a.label, value: n >= MIN_FAST ? scale(frac) : null, seen: n };
    }
    const rows = stats.filter((s) => (a.topics as readonly string[]).includes(s.topic));
    const seen = rows.reduce((s, r) => s + r.seen, 0);
    const mastery = seen ? rows.reduce((s, r) => s + r.mastery * r.seen, 0) / seen : 0;
    return { key: a.key, label: a.label, value: seen >= MIN_SEEN ? scale(mastery) : null, seen };
  });
  const known = axes.filter((a) => a.value != null).map((a) => a.value!);
  return { axes, ovr: known.length >= 3 ? Math.round(known.reduce((s, v) => s + v, 0) / known.length) : null };
}
