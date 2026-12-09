/**
 * Sadržaj igara (tablica game_items): opis formata, provjera uvoza, pregled i upute za Claude.
 * Bez server koda – koristi se i u adminu u pregledniku (provjera prije uvoza).
 */
import { BINGO_CATS, bingoTags } from './bingo';

export type ContentGame = 'visanize' | 'redoslijed' | 'uljez' | 'veze' | 'bingo' | 'lanac';
export type Parsed = { payload: Record<string, unknown>; difficulty: number; key: string };

export const DIFF_LABEL: Record<number, string> = { 1: 'Lako', 2: 'Srednje', 3: 'Teško' };

/** Kategorije za Višu ili nižu koje igra već poznaje; nove se mogu dodati s naslovom i jedinicom. */
export const HOL_BUILTIN: Record<string, { title: string; unit: string; more: string; less: string }> = {
  lp: { title: 'Naslovi prvaka Europe', unit: 'naslova LP', more: 'Više', less: 'Manje' },
  zlatna: { title: 'Zlatne lopte', unit: 'Zlatnih lopti', more: 'Više', less: 'Manje' },
  sp: { title: 'Naslovi prvaka svijeta', unit: 'naslova SP', more: 'Više', less: 'Manje' },
  osnovan: { title: 'Godina osnutka kluba', unit: 'osnovan', more: 'Kasnije', less: 'Ranije' },
};

const NAT = BINGO_CATS.filter((c) => c.group === 'nat').map((c) => c.key.slice(4));
const CLUBS = BINGO_CATS.filter((c) => c.group === 'club').map((c) => c.key.slice(5));
const TROPHIES = BINGO_CATS.filter((c) => c.group === 'trophy').map((c) => c.key);
const LEAGUES = BINGO_CATS.filter((c) => c.group === 'league').map((c) => c.key.slice(3));
const CLUB_LIST = BINGO_CATS.filter((c) => c.group === 'club').map((c) => `${c.key.slice(5)} ${c.label}`).join(', ');
const LEAGUE_LIST = BINGO_CATS.filter((c) => c.group === 'league').map((c) => `${c.key.slice(3)} (${c.label.replace('Igrao u ', '')})`).join(', ');

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
const str = (v: unknown, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const diffOf = (v: unknown) => (typeof v === 'number' && v >= 1 && v <= 3 ? Math.round(v) : 2);

type Spec = {
  label: string;
  icon: string;
  what: string;
  /** opis jednog zapisa za Claude */
  format: string;
  example: unknown[];
  rules: string[];
  difficulty: string;
  parse: (o: Record<string, unknown>) => Parsed | string;
  preview: (p: Record<string, unknown>) => { title: string; sub?: string };
  /** koliko ih treba da igra bude zanimljiva */
  target: number;
  schema: Record<string, unknown>;
};

const obj = (props: Record<string, unknown>, req = Object.keys(props)) => ({ type: 'object', additionalProperties: false, required: req, properties: props });

export const CONTENT: Record<ContentGame, Spec> = {
  visanize: {
    label: 'Viša ili niža',
    icon: '⬆️',
    what: 'Igrač vidi broj za jedan pojam i pogađa je li broj sljedećeg pojma iz iste kategorije veći ili manji. Igra jednu kategoriju po partiji.',
    format: '{ "cat": "šifra kategorije", "label": "pojam", "value": broj, "title"?: "naslov nove kategorije", "unit"?: "jedinica", "more"?: "Više", "less"?: "Manje" }',
    example: [
      { cat: 'lp', label: 'Real Madrid', value: 15 },
      { cat: 'repgol', title: 'Golovi za reprezentaciju', unit: 'golova za reprezentaciju', label: 'Davor Šuker', value: 45 },
    ],
    rules: [
      `Postojeće kategorije: ${Object.entries(HOL_BUILTIN).map(([k, v]) => `"${k}" (${v.title})`).join(', ')}. Za novu kategoriju smisli kratku šifru i u SVAKI zapis te kategorije stavi "title" i "unit" (po želji "more"/"less", npr. "Kasnije"/"Ranije" za godine).`,
      'Brojevi moraju biti točni i provjerljivi, stanje zaključno s 2025. (za stvari koje se mijenjaju napiši to u "title").',
      'Jedna kategorija treba barem 15 pojmova s raznolikim brojevima (ne svi 1 ili 2).',
    ],
    difficulty: 'Težina se ne upisuje – ovdje je težina razlika između dva broja (igra je sama slaže).',
    parse: (o) => {
      const cat = str(o.cat, 20).toLowerCase().replace(/[^a-z0-9_]/g, '');
      const label = str(o.label, 80);
      const value = typeof o.value === 'number' ? o.value : Number(o.value);
      if (!cat) return 'nedostaje "cat"';
      if (!label) return 'nedostaje "label"';
      if (!Number.isFinite(value)) return '"value" mora biti broj';
      if (!HOL_BUILTIN[cat] && !str(o.title)) return `nova kategorija "${cat}" treba "title" i "unit"`;
      const payload: Record<string, unknown> = { cat, label, value };
      for (const k of ['title', 'unit', 'more', 'less'] as const) if (str(o[k])) payload[k] = str(o[k], 60);
      return { payload, difficulty: 2, key: `${cat}|${fold(label)}` };
    },
    preview: (p) => ({ title: `${p.label} – ${p.value}`, sub: (p.title as string) ?? HOL_BUILTIN[p.cat as string]?.title ?? (p.cat as string) }),
    target: 120,
    schema: obj({ cat: { type: 'string' }, label: { type: 'string' }, value: { type: 'number' }, title: { type: 'string' }, unit: { type: 'string' } }, ['cat', 'label', 'value', 'title', 'unit']),
  },
  redoslijed: {
    label: 'Redoslijed',
    icon: '📅',
    what: 'Igrač dobije 4 nogometna događaja i slaže ih od najstarijeg prema najnovijem.',
    format: '{ "label": "kratak opis događaja", "year": godina, "diff": 1–3 }',
    example: [{ label: '„Čudo u Istanbulu” – Liverpool protiv Milana', year: 2005, diff: 1 }],
    rules: [
      'Opis kratak (do ~70 znakova), jednoznačan i bez godine u tekstu.',
      'Raznolikost: finala, transferi, rekordi, osnutci, SP/EP, HNL i hrvatska reprezentacija.',
      'Godina mora biti točna.',
    ],
    difficulty: '1 = poznato gotovo svima, 2 = pravi navijač zna, 3 = za znalce (manje poznati događaji ili teško smjestiti u vrijeme).',
    parse: (o) => {
      const label = str(o.label, 100);
      const year = Number(o.year);
      if (!label) return 'nedostaje "label"';
      if (!Number.isInteger(year) || year < 1850 || year > 2030) return '"year" mora biti godina';
      return { payload: { label, year }, difficulty: diffOf(o.diff), key: fold(label) };
    },
    preview: (p) => ({ title: p.label as string, sub: String(p.year) }),
    target: 150,
    schema: obj({ label: { type: 'string' }, year: { type: 'integer' }, diff: { type: 'integer' } }),
  },
  uljez: {
    label: 'Uljez',
    icon: '🕵️',
    what: 'Igrač dobije 4 pojma: tri imaju nešto zajedničko, jedan je uljez. Nakon odgovora vidi objašnjenje.',
    format: '{ "options": ["A", "B", "C", "D"], "odd": indeks uljeza 0–3, "why": "kratko objašnjenje", "diff": 1–3 }',
    example: [{ options: ['Ajax', 'PSV', 'Anderlecht', 'Feyenoord'], odd: 2, why: 'Anderlecht nije nizozemski klub.', diff: 1 }],
    rules: [
      'Mora postojati JEDAN jasan uljez – provjeri da se ne može tvrditi da je neki drugi pojam uljez po nekom drugom pravilu.',
      '"why" u jednoj rečenici objasni što tri pojma dijele (i zašto uljez ne).',
      'Raznolikost: klubovi, igrači, treneri, stadioni, reprezentacije, trofeji.',
    ],
    difficulty: '1 = očito (liga/država), 2 = treba znati karijeru ili trofej, 3 = zamka (sva četiri izgledaju slično).',
    parse: (o) => {
      const options = Array.isArray(o.options) ? o.options.map((x) => str(x, 60)).filter(Boolean) : [];
      const odd = Number(o.odd);
      const why = str(o.why, 200);
      if (options.length !== 4) return '"options" mora imati točno 4 pojma';
      if (new Set(options.map(fold)).size !== 4) return 'pojmovi se ponavljaju';
      if (!Number.isInteger(odd) || odd < 0 || odd > 3) return '"odd" mora biti 0, 1, 2 ili 3';
      if (!why) return 'nedostaje "why"';
      return { payload: { options, odd, why }, difficulty: diffOf(o.diff), key: options.map(fold).sort().join('|') };
    },
    preview: (p) => ({ title: (p.options as string[]).map((x, i) => (i === p.odd ? `[${x}]` : x)).join(' · '), sub: p.why as string }),
    target: 200,
    schema: obj({ options: { type: 'array', items: { type: 'string' } }, odd: { type: 'integer' }, why: { type: 'string' }, diff: { type: 'integer' } }),
  },
  veze: {
    label: 'Veze',
    icon: '🧩',
    what: '16 pojmova treba razvrstati u 4 skupine po 4 koje imaju nešto zajedničko. Svaki dan je jedna slagalica za sve.',
    format: '{ "groups": [ { "name": "što ih veže", "items": ["a","b","c","d"] } ×4 ], "diff": 1–3 }',
    example: [{ groups: [
      { name: 'Engleski stadioni', items: ['Anfield', 'Old Trafford', 'Emirates', 'Stamford Bridge'] },
      { name: 'Talijanski klubovi', items: ['Milan', 'Inter', 'Juventus', 'Napoli'] },
      { name: 'Zlatna kopačka na SP-u', items: ['Šuker', 'Klose', 'Kane', 'Mbappé'] },
      { name: 'Treneri s barem 3 naslova LP', items: ['Ancelotti', 'Zidane', 'Paisley', 'Guardiola'] },
    ], diff: 2 }],
    rules: [
      'Svih 16 pojmova različito; svaki pojam smije točno pripadati samo SVOJOJ skupini.',
      'Najbolje slagalice imaju „crvene haringe”: pojam koji izgleda kao da pripada drugoj skupini (npr. Milan kao grad i kao klub).',
      'Skupine poredaj od najlakše do najteže. Pojmovi kratki (prezime ili kratko ime kluba).',
    ],
    difficulty: '1 = sve skupine očite, 2 = jedna-dvije zamke, 3 = teške veze i puno zamki.',
    parse: (o) => {
      const groups = Array.isArray(o.groups) ? o.groups : [];
      if (groups.length !== 4) return '"groups" mora imati točno 4 skupine';
      const clean = groups.map((g) => {
        const r = (g ?? {}) as Record<string, unknown>;
        return { name: str(r.name, 80), items: Array.isArray(r.items) ? r.items.map((x) => str(x, 30)).filter(Boolean) : [] };
      });
      if (clean.some((g) => !g.name)) return 'svaka skupina treba "name"';
      if (clean.some((g) => g.items.length !== 4)) return 'svaka skupina treba točno 4 pojma';
      const all = clean.flatMap((g) => g.items.map(fold));
      if (new Set(all).size !== 16) return 'pojmovi se ponavljaju između skupina';
      return { payload: { groups: clean }, difficulty: diffOf(o.diff), key: [...all].sort().join('|') };
    },
    preview: (p) => ({ title: (p.groups as { name: string }[]).map((g) => g.name).join(' · '), sub: (p.groups as { items: string[] }[]).map((g) => g.items.join(', ')).join(' / ') }),
    target: 120,
    schema: obj({ groups: { type: 'array', items: obj({ name: { type: 'string' }, items: { type: 'array', items: { type: 'string' } } }) }, diff: { type: 'integer' } }),
  },
  bingo: {
    label: 'Bingo (igrači)',
    icon: '🎱',
    what: 'Igrač dobiva igrače jednog po jednog i stavlja ih na ploču s kategorijama (klub, reprezentacija, trofej, pozicija).',
    format: '{ "name": "Ime Prezime", "nat": "šifra države", "clubs": ["šifre klubova"], "leagues": ["šifre liga"], "trophies": ["šifre trofeja"], "pos": "gk" | "def" | "" }',
    example: [{ name: 'Luka Modrić', nat: 'hr', clubs: ['din', 'tot', 'rma', 'mil'], leagues: ['hr', 'en', 'es', 'it'], trophies: ['ucl', 'ballon'], pos: '' }],
    rules: [
      `Klubovi – navedi SVE iz ovog popisa za koje je igrao seniorski (i posudbe sa službenim nastupima), ostale izostavi: ${CLUB_LIST}.`,
      `Lige – SVE u kojima je igrao seniorski: ${LEAGUE_LIST}. „as” = bilo koja azijska liga (Kina, Japan, Koreja, Saudijska Arabija, Katar, UAE…).`,
      'Podaci moraju biti POTPUNI: igra pita „je li igrao za X” – ako klub ili liga fali, igrač će biti krivo ocijenjen. Ako nisi siguran za cijelu karijeru, izostavi igrača.',
      'Publika su znalci: osim zvijezda dodaj i kultne igrače, regionalne putnike i solidne reprezentativce (vidi Profil pitanja).',
      `Države: ${NAT.join(', ')} – za ostale napiši dvoslovnu ISO šifru malim slovima.`,
      `Trofeji kao igrač: ${TROPHIES.join(', ')} (ucl = Kup prvaka/LP, wc = SP, euro = EP, ballon = Zlatna lopta, el = Kup UEFA/EL).`,
      '"pos": "gk" za vratare, "def" za braniče, inače prazno. Svi klubovi u karijeri iz popisa moraju biti navedeni (i posudbe sa službenim nastupima).',
    ],
    difficulty: 'Težina se ne upisuje.',
    parse: (o) => {
      const name = str(o.name, 60);
      const nat = str(o.nat, 2).toLowerCase();
      const clubs = Array.isArray(o.clubs) ? o.clubs.map((x) => str(x, 5).toLowerCase()) : [];
      const leagues = Array.isArray(o.leagues) ? o.leagues.map((x) => str(x, 3).toLowerCase()) : [];
      const badLg = leagues.find((l) => !LEAGUES.includes(l));
      if (badLg) return `nepoznata liga "${badLg}"`;
      const trophies = Array.isArray(o.trophies) ? o.trophies.map((x) => str(x, 8).toLowerCase()) : [];
      const pos = str(o.pos, 3).toLowerCase();
      if (!name) return 'nedostaje "name"';
      if (!/^[a-z]{2}$/.test(nat)) return '"nat" mora biti dvoslovna šifra';
      const badClub = clubs.find((c) => !CLUBS.includes(c));
      if (badClub) return `nepoznat klub "${badClub}"`;
      const badT = trophies.find((t) => !TROPHIES.includes(t));
      if (badT) return `nepoznat trofej "${badT}"`;
      if (pos && pos !== 'gk' && pos !== 'def') return '"pos" mora biti gk, def ili prazno';
      if (!leagues.length) return 'nedostaje "leagues" (u kojim je ligama igrao)';
      const tags = [`nat:${nat}`, ...[...new Set(clubs)].map((c) => `club:${c}`), ...[...new Set(leagues)].map((l) => `lg:${l}`), ...[...new Set(trophies)], ...(pos ? [pos] : [])];
      return { payload: { name, tags, v: 2 }, difficulty: 2, key: fold(name) };
    },
    preview: (p) => ({ title: p.name as string, sub: bingoTags(p).map((t) => BINGO_CATS.find((c) => c.key === t)?.label ?? t.replace('nat:', '').toUpperCase()).join(', ') }),
    target: 300,
    schema: obj({ name: { type: 'string' }, nat: { type: 'string' }, clubs: { type: 'array', items: { type: 'string' } }, leagues: { type: 'array', items: { type: 'string' } }, trophies: { type: 'array', items: { type: 'string' } }, pos: { type: 'string' } }),
  },
  lanac: {
  label: 'Lanac',
  icon: '🔗',
  what: 'Igrač povezuje dva nogometaša preko suigrača (isti klub ili ista reprezentacija u isto vrijeme). Svaku poveznicu koju upiše provjerava AI, pa smije upisati bilo kojeg igrača.',
  format: '{ "start": "Ime Prezime", "target": "Ime Prezime", "path": ["start", "…suigrači…", "target"], "diff": 1–3 }',
  example: [{ start: 'Zlatan Ibrahimović', target: 'Kylian Mbappé', path: ['Zlatan Ibrahimović', 'Marco Verratti', 'Kylian Mbappé'], diff: 1 }],
  rules: [
    'Start i cilj NIKAD nisu bili suigrači (ni u klubu ni u reprezentaciji).',
    '"path" je jedan ispravan, što kraći put: svaka dva susjedna igrača bila su suigrači u isto vrijeme. Provjeri svaku poveznicu.',
    'Igrači barem srednje poznati, da se može smisliti put; razdoblje uglavnom 1990.–danas, s balkanskim vezama gdje je prirodno.',
  ],
  difficulty: '1 = jedan igrač između, poznata imena; 2 = dva igrača između ili manje očita veza; 3 = tri između ili različita razdoblja/lige.',
  parse: (o) => {
    const start = str(o.start, 60);
    const target = str(o.target, 60);
    const path = Array.isArray(o.path) ? o.path.map((x) => str(x, 60)).filter(Boolean) : [];
    if (!start || !target) return 'nedostaje "start" ili "target"';
    if (fold(start) === fold(target)) return 'start i cilj su isti igrač';
    if (path.length < 3) return '"path" treba barem 3 igrača (start, netko između, cilj)';
    if (fold(path[0]) !== fold(start) || fold(path[path.length - 1]) !== fold(target)) return '"path" mora početi startom i završiti ciljem';
    if (new Set(path.map(fold)).size !== path.length) return 'igrač se ponavlja u "path"';
    const diff = typeof o.diff === 'number' ? diffOf(o.diff) : Math.min(3, path.length - 2);
    return { payload: { start, target, path }, difficulty: diff, key: `${fold(start)}|${fold(target)}` };
  },
  preview: (p) => ({ title: `${p.start} → ${p.target}`, sub: (p.path as string[]).join(' → ') }),
  target: 90,
  schema: obj({ start: { type: 'string' }, target: { type: 'string' }, path: { type: 'array', items: { type: 'string' } }, diff: { type: 'integer' } }),
},
};

export const CONTENT_GAMES = Object.keys(CONTENT) as ContentGame[];
export const isContentGame = (g: string): g is ContentGame => g in CONTENT;

/** Ključ za otkrivanje duplikata za već spremljeni zapis. */
export function keyOf(game: ContentGame, payload: Record<string, unknown>) {
  if (game === 'bingo') return fold(String(payload.name ?? ''));
  const r = CONTENT[game].parse({ ...payload, diff: 2 });
  return typeof r === 'string' ? '' : r.key;
}

/** Iz zalijepljenog teksta (JSON niz, {items:[…]} ili JSON unutar ```) izvuci zapise. */
export function parseImport(game: ContentGame, text: string, existing: Set<string>) {
  let raw: unknown;
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    raw = JSON.parse(t);
  } catch {
    const m = t.match(/\[[\s\S]*\]/);
    try { raw = m ? JSON.parse(m[0]) : null; } catch { raw = null; }
  }
  if (raw && !Array.isArray(raw) && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) raw = (raw as { items: unknown[] }).items;
  if (!Array.isArray(raw)) return { error: 'Nisam našao JSON niz. Zalijepi točno ono što je Claude vratio.' as const };
  const ok: (Parsed & { i: number })[] = [];
  const bad: { i: number; why: string }[] = [];
  const dup: number[] = [];
  const seen = new Set(existing);
  raw.forEach((o, i) => {
    const r = o && typeof o === 'object' ? CONTENT[game].parse(o as Record<string, unknown>) : 'nije objekt';
    if (typeof r === 'string') bad.push({ i: i + 1, why: r });
    else if (seen.has(r.key)) dup.push(i + 1);
    else { seen.add(r.key); ok.push({ ...r, i: i + 1 }); }
  });
  return { ok, bad, dup, total: raw.length };
}

/** Upute koje kopiraš u svoj Claude chat. */
export function claudeBrief(game: ContentGame, opts: { count: number; diff?: number; theme?: string; existing: string[] }) {
  const s = CONTENT[game];
  return `Pišem sadržaj za nogometnu kviz-aplikaciju (ekipa iz Hrvatske/BiH, europski nogomet 1990.–danas, ali i povijest).

PUBLIKA: iskusni igrači pub-kvizova i ljudi koji podrobno prate nogomet. Opće poznate stvari za njih su dosadne.
„Lako” znači lako za znalca, ne za povremenog navijača.

IGRA: ${s.label}
${s.what}

ZADATAK: napiši ${opts.count} novih zapisa${opts.diff ? ` težine ${opts.diff} (${DIFF_LABEL[opts.diff]})` : ' – otprilike 20 % lakih, 40 % srednjih i 40 % teških'}${opts.theme ? `, tema: ${opts.theme}` : ''}.

FORMAT JEDNOG ZAPISA:
${s.format}

PRAVILA:
${s.rules.map((r) => `- ${r}`).join('\n')}
- Sve na hrvatskom (imena igrača i klubova kako se pišu kod nas).
- Prije nego vratiš odgovor, provjeri svaku činjenicu; ako nisi siguran, izostavi zapis.

TEŽINA ("diff"): ${s.difficulty}

PRIMJER:
${JSON.stringify(s.example, null, 2)}
${opts.existing.length ? `\nOVO VEĆ POSTOJI – ne ponavljaj:\n${opts.existing.slice(0, 250).join('\n')}${opts.existing.length > 250 ? `\n… i još ${opts.existing.length - 250}` : ''}\n` : ''}
Vrati SAMO JSON niz zapisa, bez ikakvog drugog teksta.`;
}
