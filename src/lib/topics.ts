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

export function isListFormat(format: string) {
  return format === 'Nabrajanje' || format === 'Damoklov mač' || format === 'Postava';
}
