// Vrsta pitanja = ŠTO pitanje pita (odvojeno od formata, koji kaže KAKO izgleda).
// Npr. slika s Wikipedije može biti format "Slika", a vrsta "Karijera".
export const KINDS = [
  'Igrač',
  'Karijera',
  'Postava',
  'Grb',
  'Stadion',
  'Klub',
  'Trener',
  'Utakmica',
  'Transfer',
  'Trofej',
  'Rekord',
  'Ostalo',
] as const;

export type Kind = (typeof KINDS)[number];

export function isKind(v: unknown): v is Kind {
  return typeof v === 'string' && (KINDS as readonly string[]).includes(v);
}
