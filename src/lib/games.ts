/** Katalog igara (za kartice, izbornik i nazive). Bez server koda – smije se koristiti i u pregledniku. */
export type GameId = 'penali' | 'sezdeset' | 'prezivljavanje' | 'karijera' | 'toplista' | 'visanize' | 'redoslijed' | 'uljez' | 'veze' | 'bingo' | 'lanac';

export type GameMeta = {
  id: GameId;
  label: string;
  icon: string;
  desc: string;
  rules: string[];
  solo: boolean;
  duel: boolean;
  unit: string;
  isNew?: boolean;
};

export const GAMES: GameMeta[] = [
  { id: 'penali', label: 'Penali', icon: '⚽', desc: '5 pitanja, točan odgovor je gol', rules: ['Oboje pucate ista pitanja, svako ima svoj sat.', 'Neriješeno ide na raspucavanje.'], solo: false, duel: true, unit: 'golova' },
  { id: 'sezdeset', label: '60 sekundi', icon: '⏱', desc: 'Nabroji što više u minuti', rules: ['Biraš temu (ili upišeš svoju).', 'Točno +1, netočno −1 – AI sudac provjeri na kraju.'], solo: true, duel: true, unit: 'bodova' },
  { id: 'visanize', label: 'Viša ili niža', icon: '⬆️', desc: 'Više ili manje? Niz do prve greške', rules: ['Vidiš broj za prvi pojam, pogađaš je li sljedeći veći ili manji.', '15 sekundi po odluci, kraj kod prve greške.'], solo: true, duel: true, unit: 'zaredom' },
  { id: 'redoslijed', label: 'Redoslijed', icon: '📅', desc: 'Složi događaje po vremenu', rules: ['5 rundi po 4 događaja.', 'Bod za svaki događaj na pravom mjestu.'], solo: true, duel: true, unit: 'od 20' },
  { id: 'uljez', label: 'Uljez', icon: '🕵️', desc: 'Koji od 4 ne pripada?', rules: ['10 rundi, 15 sekundi svaka.', 'Nakon svake vidiš zašto.'], solo: true, duel: true, unit: 'od 10' },
  { id: 'bingo', label: 'Bingo', icon: '🎱', desc: 'Igrač po igrač na ploču 4×4', rules: ['Igrači dolaze jedan po jedan – stavi ga u polje kojem pripada.', 'Krivo polje ili preskok troše kartu. Jedan džoker po igri.', 'Popuni svih 16 polja s 22 karte.'], solo: true, duel: true, unit: 'polja' },
  { id: 'lanac', label: 'Lanac', icon: '🔗', desc: 'Poveži dva igrača preko suigrača', rules: ['Od prvog do drugog igrača preko suigrača (isti klub ili reprezentacija u isto vrijeme).', 'Bilo koji igrač na svijetu – AI provjerava. 3 runde po 2 minute.', 'Što kraći lanac, više bodova (do 5 po rundi). 10 igara dnevno.'], solo: true, duel: true, unit: 'od 15' },
  { id: 'veze', label: 'Veze', icon: '🧩', desc: '16 pojmova u 4 skupine', rules: ['Odaberi 4 pojma koja imaju nešto zajedničko.', 'Najviše 4 greške. Svaki put nova slagalica koju još nisi igrao.'], solo: true, duel: true, unit: 'bodova' },
  { id: 'prezivljavanje', label: 'Preživljavanje', icon: '🔥', desc: 'Pitanja dok ne promašiš', rules: ['Pitanja su sve teža.', 'Jedan krivi odgovor – kraj.'], solo: true, duel: true, unit: 'zaredom' },
  { id: 'karijera', label: 'Pogodi karijeru', icon: '🔎', desc: 'Igrač po klubovima', rules: ['Klubovi se otkrivaju jedan po jedan.', 'Što ranije pogodiš, više bodova.'], solo: true, duel: true, unit: 'bodova' },
  { id: 'toplista', label: 'Imenuj postavu', icon: '📋', desc: '11 igrača u 2 minute', rules: ['Upiši prezimena igrača iz postave.', '2 minute za cijelu postavu.'], solo: true, duel: true, unit: 'od 11' },
];

export const gameMeta = (id: string) => GAMES.find((g) => g.id === id);

export const playHref = (kind: string, id: number) => (kind === 'penali' ? `/igraj/penali/${id}` : kind === 'sezdeset' ? `/igraj/60/${id}` : `/igraj/dvoboj/${id}`);
