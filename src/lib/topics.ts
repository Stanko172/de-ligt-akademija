// Domaći nogomet = Hrvatska i BiH (klubovi, lige, i reprezentacija BiH).
// Reprezentacije = samo reprezentacija Hrvatske.
export const TOPICS = [
  'Domaći nogomet',
  'Reprezentacije',
  'SP/EP',
  'Europska natjecanja',
  'Europske lige',
  'Ostale lige',
  'Povijest',
] as const;

export type Topic = (typeof TOPICS)[number];

export const FORMATS = [
  'Otvoreno',
  'ABC',
  'Karijera',
  'Transfer put',
  'Postava',
  'Slika',
  'Tragovi',
  'Asocijacija',
  'Nabrajanje',
  'Damoklov mač',
] as const;

export type Format = (typeof FORMATS)[number];

/** Kako se format zove ekipi u aplikaciji (Transfer put se više ne prikazuje). */
export const FORMAT_LABELS: Record<string, string> = {
  Otvoreno: 'Otvorena pitanja',
  ABC: 'ABC (4 ponuđena)',
  Karijera: 'Karijere',
  Postava: 'Postave (prvih 11)',
  Slika: 'Slike',
  Tragovi: 'Tragovi',
  Asocijacija: 'Asocijacije',
  Nabrajanje: 'Nabrajanje',
  'Damoklov mač': 'Damoklov mač',
};

/** Formati koje generator piše ("Transfer put" je zamijenila Karijera s nastupima i golovima). */
export const GEN_FORMATS = FORMATS.filter((f) => f !== 'Transfer put');

export function isListFormat(format: string) {
  return format === 'Nabrajanje' || format === 'Damoklov mač' || format === 'Postava';
}
