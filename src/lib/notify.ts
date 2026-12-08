/** Vrste obavijesti koje korisnik može uključiti (sve su isključene dok ih sam ne uključi). */
export const NOTIFY_KINDS = [
  { id: 'duel', icon: '⚔️', label: 'Izazovi', hint: 'Netko te izaziva ili zove na igru uživo' },
  { id: 'result', icon: '🏁', label: 'Rezultati dvoboja', hint: 'Protivnik je odigrao – pogledaj tko je pobijedio' },
  { id: 'daily', icon: '📅', label: 'Podsjetnik na dnevni kviz', hint: 'Navečer, samo ako ga taj dan još nisi igrao' },
  { id: 'streak', icon: '🔥', label: 'Niz u opasnosti', hint: 'Kad bi ti se prekinuo niz dana zaredom' },
] as const;
export type NotifyKind = (typeof NOTIFY_KINDS)[number]['id'];
export type NotifyPrefs = Partial<Record<NotifyKind, boolean>>;

export const DAILY_CAP = 2;
/** Tiho vrijeme (lokalno): ništa se ne šalje od 22 do 8 h. */
export function isQuietHour(d = new Date(), tz = 'Europe/Sarajevo') {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(d));
  return h >= 22 || h < 8;
}
