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
  osnovan: { title: 'Godina osnutka kluba', unit: 'osnovan', more: 'Kasnije', less: 'Ranije' },
  stadion: { title: 'Kapacitet stadiona', unit: 'mjesta', more: 'Više', less: 'Manje' },
  zkop: { title: 'Golovi dobitnika Zlatne kopačke u sezoni', unit: 'golova u ligi', more: 'Više', less: 'Manje' },
  repgolsv: { title: 'Golovi za reprezentaciju (umirovljeni)', unit: 'golova za reprezentaciju', more: 'Više', less: 'Manje' },
  repgol: { title: 'Golovi za Hrvatsku', unit: 'golova za reprezentaciju', more: 'Više', less: 'Manje' },
  repnast: { title: 'Nastupi za Hrvatsku', unit: 'nastupa za reprezentaciju', more: 'Više', less: 'Manje' },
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
      { cat: 'repgol', title: 'Golovi za reprezentaciju', unit: 'golova za reprezentaciju', label: 'Davor Šuker', value: 45 },
      { cat: 'repnast', title: 'Nastupi za reprezentaciju', unit: 'nastupa za reprezentaciju', label: 'Darijo Srna', value: 134 },
    ],
    rules: [
      `Postojeće kategorije: ${Object.entries(HOL_BUILTIN).map(([k, v]) => `"${k}" (${v.title})`).join(', ')}. Za novu kategoriju smisli kratku šifru i u SVAKI zapis te kategorije stavi "title" i "unit" (po želji "more"/"less", npr. "Kasnije"/"Ranije" za godine).`,
      'Brojevi moraju biti točni i provjerljivi, stanje zaključno s 2025. (za stvari koje se mijenjaju napiši to u "title").',
      'Jedna kategorija treba barem 15 pojmova s raznolikim brojevima. Kategorije s malim brojevima (naslovi i trofeji 1–5, npr. naslovi LP, Zlatne lopte, naslovi SP) se ne koriste: previše jednakih, a općepoznate su. Za igrače koji još igraju brojevi se mijenjaju – uzimaj umirovljene.',
      'Za znalce su najbolje kategorije s BLISKIM brojevima: nastupi za reprezentaciju, golovi za reprezentaciju, golovi ili nastupi u LP, kapacitet stadiona, nastupi u ligi za klub. Ne iznosi transfera (izvori se ne slažu). Brojke se uzimaju s Wikipedije.',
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
    example: [{ label: 'Hajduk u četvrtfinalu Lige prvaka protiv Ajaxa', year: 1995, diff: 3 }],
    rules: [
      'Opis kratak (do ~70 znakova), jednoznačan i bez godine u tekstu.',
      'Raznolikost: finala manjih natjecanja, transferi, debiji, smjene trenera, rekordi, SP/EP kvalifikacije, HNL, BiH, regija.',
      'Najteže je kad su događaji blizu u vremenu (isto desetljeće ili iste godine) – zato puno događaja iz svakog desetljeća, od 1990-ih do danas.',
      'Godina mora biti točna.',
    ],
    difficulty: '1 = ~70 % ekipe zna godinu otprilike, 2 = ~50 %, 3 = 15–30 % (događaj je poznat, ali ga je teško smjestiti u godinu).',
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
    example: [{ options: ['Boban', 'Bokšić', 'Šuker', 'Asanović'], odd: 3, why: 'Boban (Milan 1994.), Bokšić (Marseille 1993.) i Šuker (Real 1998.) osvojili su Ligu prvaka; Asanović nije.', diff: 2 }],
    rules: [
      'Mora postojati JEDAN jasan uljez – provjeri da se ne može tvrditi da je neki drugi pojam uljez po nekom drugom pravilu.',
      '"why" u jednoj rečenici objasni što tri pojma dijele (i zašto uljez ne).',
      'Raznolikost: klubovi, igrači, treneri, stadioni, reprezentacije, trofeji.',
    ],
    difficulty: '1 = ~70 % ekipe riješi (treba znati karijeru ili trofej, ne državu/ligu), 2 = ~50 %, 3 = 15–30 % (zamka: sva četiri izgledaju kao da pripadaju).',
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
    difficulty: '1 = ~70 % ekipe riješi bez greške, 2 = ~50 %, 3 = 15–30 % (teške veze, crvene haringe u svakoj skupini).',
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
    what: 'Igrač dobiva igrače jednog po jednog i stavlja ih na ploču s kategorijama (klub, liga, reprezentacija, trofej, pozicija).',
    format: '{ "name": "Ime Prezime", "nat": "šifra reprezentacije", "wiki"?: "točan naslov članka na engleskoj Wikipediji" }',
    example: [{ name: 'Luka Modrić', nat: 'hr' }, { name: 'Luis Suárez', nat: 'uy', wiki: 'Luis Suárez (Uruguayan footballer)' }],
    rules: [
      'Upisuje se ime igrača kako ga ljudi znaju ("name") i njegova seniorska reprezentacija ("nat": hr, br, ar, fr, es, de, it, en, pt, nl ili dvoslovna ISO šifra malim slovima; wa Wales, sc Škotska). Reprezentacija služi kao zaštita: ako Wikipedija nađe imenjaka iz druge države, igrač ide na pregled umjesto u igru.',
      'Kad ime ima imenjake (Luis Suárez, Ronaldo, Emerson, Anderson…), dodaj "wiki" s točnim naslovom članka na engleskoj Wikipediji.',
      'Klubove, lige, reprezentaciju, poziciju i trofeje aplikacija sama čita s Wikipedije i provjerava na Wikidati – ne piši ih.',
      'Nakon upisa iz chata Claude pokrene provjeru (otvori /admin/ai-igre?provjeri=1 i pričeka da završi) i s adminom pregleda rezultat. Kad se izvori slože, podaci se upišu i igrač čeka objavu; inače ide na pregled. U igru ide tek kad ga admin objavi.',
      'Publika su znalci: osim zvijezda dodaj i kultne igrače, regionalne putnike i solidne reprezentativce (vidi Profil pitanja). Igrač mora imati članak na engleskoj Wikipediji.',
    ],
    difficulty: 'Težina se ne upisuje (procjenjuje se sama).',
    parse: (o) => {
      const name = str(o.name, 80);
      if (!name) return 'nedostaje "name"';
      const nat = str(o.nat, 3).toLowerCase();
      const wiki = str(o.wiki, 120);
      return { payload: { name, ...(nat ? { expect_nat: nat } : {}), ...(wiki ? { wiki_title: wiki } : {}) }, difficulty: 2, key: fold(name) };
    },
    preview: (p) => ({ title: p.name as string, sub: bingoTags(p).length ? bingoTags(p).map((t) => BINGO_CATS.find((c) => c.key === t)?.label ?? t.replace('nat:', '').toUpperCase()).join(', ') : 'čeka provjeru iz izvora' }),
    target: 400,
    schema: obj({ name: { type: 'string' }, nat: { type: 'string' }, wiki: { type: 'string' } }, ['name', 'nat']),
  },
  lanac: {
  label: 'Lanac',
  icon: '🔗',
  what: 'Igrač povezuje dva nogometaša preko suigrača (isti klub ili ista reprezentacija u isto vrijeme). Svaku poveznicu koju upiše provjerava AI, pa smije upisati bilo kojeg igrača.',
  format: '{ "start": "Ime Prezime", "target": "Ime Prezime", "path": ["start", "…suigrači…", "target"], "diff": 1–3 }',
  example: [{ start: 'Mario Mandžukić', target: 'Alexis Sánchez', path: ['Mario Mandžukić', 'Ivan Perišić', 'Alexis Sánchez'], diff: 2 }],
  rules: [
    'Start i cilj NIKAD nisu bili suigrači (ni u klubu ni u reprezentaciji).',
    '"path" je jedan ispravan, što kraći put: svaka dva susjedna igrača bila su suigrači u isto vrijeme. Provjeri svaku poveznicu.',
    'Igrači barem srednje poznati, da se može smisliti put; razdoblje uglavnom 1990.–danas, s balkanskim vezama gdje je prirodno.',
    'Najkraći put ne smije ići kroz megazvijezde (Ronaldo, Messi, Ibrahimović…) – inače je prelagano.',
  ],
  difficulty: '1 = ~70 % ekipe nađe put (jedan igrač između), 2 = ~50 % (dva između ili manje očita veza), 3 = 15–30 % (različita razdoblja/lige, poveznice kultni igrači).',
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

/** Letvica težine za sav novi sadržaj igara (AI generiranje i Claude chat). Odluka admina 9. 12. 2026. */
export const EXPERT_BAR = {
  levels: [
    'Lako (1) = otprilike 70 % ekipe iskusnih kvizaša to zna.',
    'Srednje (2) = otprilike polovica ekipe zna.',
    'Teško (3) = zna 15–30 % ekipe; netko će reći „to sam znao!”, ali većina ne.',
  ],
  banned: [
    'Ono što zna svaki navijač: Zlatne lopte i rekordi Messija i Ronalda, godine osnutka velikih klubova (Barcelona, Real, Juventus…), broj LP Reala/Milana, prvi SP 1930., Istanbul 2005., Fergusonov odlazak, Zidaneov udarac glavom i slično.',
    'Uljez po očitom pravilu (država, grad, liga) koji se riješi u sekundi.',
    'Lanac kroz najslavnije igrače (Ronaldo, Messi, Ibrahimović…) kao poveznice.',
  ],
  focus: [
    'Sva razdoblja od 1990. do danas, ravnomjerno – 2010-e i 2020-e jednako kao 90-e i 2000-e (povijest prije 1990. kad je zanimljivo).',
    'Što je novije, to dublje ispod površine: za zadnjih 10-ak godina ne pitaj o zvijezdama i velikim naslovima nego o manje poznatim igračima, transferima, golovima i detaljima – svježe je, pa i manje poznato znalci prate.',
    'Kultni igrači, „putnici” po ligama, igrači koji su bljesnuli pa nestali, treneri.',
    'Niže europske lige (Portugal, Nizozemska, Belgija, Škotska, Grčka, Turska, Rusija) i Balkan: HNL, BiH, Srbija, Slovenija, bivša Jugoslavija.',
    'Hrvati i regija da, ali ne u svakom zapisu: otprilike četvrtina do trećina, ostalo strani igrači, klubovi i događaji.',
    'Detalji koje znaju oni koji su gledali: tko je zabio, tko je promašio penal, kome je to bio jedini trofej.',
  ],
  mix: 'Kad težina nije zadana: otprilike 20 % lakih, 40 % srednjih, 40 % teških – ali po gornjoj letvici, ne po letvici povremenog navijača.',
};

/** Upute koje kopiraš u svoj Claude chat. */
export function claudeBrief(game: ContentGame, opts: { count: number; diff?: number; theme?: string; existing: string[] }) {
  const s = CONTENT[game];
  return `Pišem sadržaj za nogometnu kviz-aplikaciju (ekipa iz Hrvatske/BiH, europski nogomet 1990.–danas, ali i povijest).

PUBLIKA: iskusni igrači pub-kvizova i ljudi koji podrobno prate nogomet. Opće poznate stvari za njih su dosadne.

LETVICA TEŽINE:
${EXPERT_BAR.levels.map((r) => `- ${r}`).join('\n')}

ZABRANJENO:
${EXPERT_BAR.banned.map((r) => `- ${r}`).join('\n')}

FOKUS:
${EXPERT_BAR.focus.map((r) => `- ${r}`).join('\n')}

IGRA: ${s.label}
${s.what}

ZADATAK: napiši ${opts.count} novih zapisa${opts.diff ? ` težine ${opts.diff} (${DIFF_LABEL[opts.diff]})` : ` – ${EXPERT_BAR.mix}`}${opts.theme ? `, tema: ${opts.theme}` : ''}.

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
