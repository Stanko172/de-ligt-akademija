import 'server-only';
import { askJson, MODELS } from './ai';
import { BINGO_CATS } from './bingo';
import { createAdminClient } from './supabase/admin';
import { wikidataTeams, wikiProfile, type CareerRow, type WikiProfile } from './wiki';

/**
 * Činjenice o igračima iz izvora, ne iz AI pamćenja:
 *  - klubovi, reprezentacija, pozicija i odlikovanja s engleske Wikipedije (infobox + „Honours”),
 *  - druga, neovisna provjera klubova s Wikidate,
 *  - klub → naša šifra i liga iz tablice club_map (nepoznati klub AI jednom razvrsta po zemlji, i to se pamti).
 */

const db = () => createAdminClient();
export const nkey = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[.'’]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Naslovi članaka na Wikipediji za naših 35 klubova (i česti stari nazivi). */
const CLUB_TITLES: Record<string, string[]> = {
  rma: ['Real Madrid CF'], bar: ['FC Barcelona'], bay: ['FC Bayern Munich'], juv: ['Juventus FC'], mil: ['AC Milan'],
  int: ['Inter Milan', 'FC Internazionale Milano'], mun: ['Manchester United F.C.'], che: ['Chelsea F.C.'], liv: ['Liverpool F.C.'],
  ars: ['Arsenal F.C.'], psg: ['Paris Saint-Germain F.C.', 'Paris Saint-Germain FC'], atm: ['Atlético Madrid'], bvb: ['Borussia Dortmund'],
  mci: ['Manchester City F.C.'], aja: ['AFC Ajax'], din: ['GNK Dinamo Zagreb'], haj: ['HNK Hajduk Split'], por: ['FC Porto'],
  ben: ['S.L. Benfica', 'SL Benfica'], rom: ['AS Roma', 'A.S. Roma'], laz: ['SS Lazio', 'S.S. Lazio'], nap: ['SSC Napoli', 'S.S.C. Napoli'],
  val: ['Valencia CF'], sev: ['Sevilla FC'], tot: ['Tottenham Hotspur F.C.'], s04: ['FC Schalke 04'], mon: ['AS Monaco FC'],
  om: ['Olympique de Marseille'], gal: ['Galatasaray S.K. (football)'], fen: ['Fenerbahçe S.K. (football)'], fio: ['ACF Fiorentina'],
  par: ['Parma Calcio 1913', 'Parma AC', 'Parma FC', 'A.C. Parma'], wol: ['VfL Wolfsburg'], lev: ['Bayer 04 Leverkusen'], psv: ['PSV Eindhoven'],
};
const CODE_BY_TITLE = new Map(Object.entries(CLUB_TITLES).flatMap(([code, ts]) => ts.map((t) => [nkey(t), code] as const)));
const CLUB_CODES = BINGO_CATS.filter((c) => c.group === 'club').map((c) => c.key.slice(5));
const LEAGUES = BINGO_CATS.filter((c) => c.group === 'league').map((c) => c.key.slice(3));
/** Liga po klubu kad je klub naš (Monaco igra francusku ligu, iako je iz Monaka). */
const LEAGUE_BY_CODE: Record<string, string> = {
  rma: 'es', bar: 'es', atm: 'es', val: 'es', sev: 'es', bay: 'de', bvb: 'de', s04: 'de', wol: 'de', lev: 'de', juv: 'it', mil: 'it', int: 'it',
  rom: 'it', laz: 'it', nap: 'it', fio: 'it', par: 'it', mun: 'en', che: 'en', liv: 'en', ars: 'en', mci: 'en', tot: 'en', psg: 'fr', mon: 'fr', om: 'fr',
  aja: 'nl', psv: 'nl', din: 'hr', haj: 'hr', por: 'pt', ben: 'pt', gal: 'tr', fen: 'tr',
};

/** Reprezentacije (engleski naziv iz infoboxa) → šifra koju koristi igra. */
const NAT: Record<string, string> = {
  croatia: 'hr', brazil: 'br', argentina: 'ar', france: 'fr', spain: 'es', germany: 'de', 'west germany': 'de', italy: 'it', england: 'en', portugal: 'pt',
  netherlands: 'nl', serbia: 'rs', 'serbia and montenegro': 'rs', 'fr yugoslavia': 'rs', yugoslavia: 'yu', 'bosnia and herzegovina': 'ba', slovenia: 'si',
  montenegro: 'me', 'north macedonia': 'mk', macedonia: 'mk', belgium: 'be', sweden: 'se', denmark: 'dk', norway: 'no', finland: 'fi', poland: 'pl',
  'czech republic': 'cz', czechia: 'cz', czechoslovakia: 'cz', romania: 'ro', bulgaria: 'bg', ukraine: 'ua', russia: 'ru', 'soviet union': 'su', cis: 'su',
  uruguay: 'uy', chile: 'cl', colombia: 'co', mexico: 'mx', 'united states': 'us', wales: 'wa', scotland: 'sc', 'northern ireland': 'ni',
  'republic of ireland': 'ie', switzerland: 'ch', austria: 'at', greece: 'gr', turkey: 'tr', hungary: 'hu', slovakia: 'sk', 'ivory coast': 'ci',
  "cote d'ivoire": 'ci', ghana: 'gh', nigeria: 'ng', cameroon: 'cm', senegal: 'sn', mali: 'ml', egypt: 'eg', morocco: 'ma', algeria: 'dz', tunisia: 'tn',
  japan: 'jp', 'south korea': 'kr', 'korea republic': 'kr', australia: 'au', liberia: 'lr', iran: 'ir', paraguay: 'py', peru: 'pe', ecuador: 'ec',
  canada: 'ca', gabon: 'ga', togo: 'tg', georgia: 'ge', armenia: 'am', iceland: 'is', albania: 'al', kosovo: 'xk', israel: 'il', guinea: 'gn',
  'dr congo': 'cd', venezuela: 've', jamaica: 'jm', 'costa rica': 'cr', 'saudi arabia': 'sa', qatar: 'qa', china: 'cn',
  belarus: 'by', lithuania: 'lt', latvia: 'lv', estonia: 'ee', moldova: 'md', azerbaijan: 'az', kazakhstan: 'kz', cyprus: 'cy',
  luxembourg: 'lu', 'faroe islands': 'fo', 'south africa': 'za', bolivia: 'bo', honduras: 'hn', panama: 'pa', 'cape verde': 'cv',
};

/** Seniorska reprezentacija iz redova infoboxa (bez U21, olimpijske, B…). */
export function seniorNational(rows: CareerRow[]) {
  return rows.filter((r) => !/\bU-?\d{2}\b|under-?\d|olympic|\bB\b|youth|amateur|beach|futsal|schools/i.test(`${r.club} ${r.link ?? ''}`));
}
/** Šifra jedne reprezentacije: iz naslova članka („Spain national football team”) ili imena („West Germany / Germany”, „Serbia and Montenegro[a]”). */
function natOfRow(r: CareerRow): string | null {
  const fromLink = r.link?.match(/^(.+?) (?:men's )?national (?:association )?football team$/i)?.[1];
  const fromName = r.club.replace(/\[[^\]]*\]/g, '').split('/').pop();
  for (const c of [fromLink, fromName]) if (c && NAT[nkey(c)]) return NAT[nkey(c)];
  return null;
}
/** Zadnja PRAVA reprezentacija – Katalonija, Francuska Gvajana, Velika Britanija (OI) i sl. se preskaču. */
export const natCode = (rows: CareerRow[]) => {
  const s = seniorNational(rows);
  for (let i = s.length - 1; i >= 0; i--) {
    const c = natOfRow(s[i]);
    if (c) return c;
  }
  return null;
};

type ClubInfo = { code: string | null; league: string | null; reserve: boolean };

/** Klubovi → naša šifra i liga; nepoznate AI jednom razvrsta (samo zemlja/natjecanje – to je pouzdano) i pamti se. */
export async function mapClubs(titles: string[]): Promise<Map<string, ClubInfo>> {
  const keys = [...new Set(titles.map(nkey).filter(Boolean))];
  const out = new Map<string, ClubInfo>();
  if (!keys.length) return out;
  const { data } = await db().from('club_map').select('key,code,league,reserve').in('key', keys);
  for (const r of data ?? []) out.set(r.key, { code: r.code, league: r.league, reserve: r.reserve });
  for (const k of keys) {
    if (out.has(k)) continue;
    const code = CODE_BY_TITLE.get(k);
    if (code) out.set(k, { code, league: LEAGUE_BY_CODE[code] ?? null, reserve: false });
  }
  const unknown = keys.filter((k) => !out.has(k));
  if (unknown.length) {
    const labelOf = new Map(titles.map((t) => [nkey(t), t]));
    const r = await askJson<{ items: { key: string; code: string; league: string; reserve: boolean }[] }>({
      model: MODELS.extract,
      maxTokens: 3000,
      schema: { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['key', 'code', 'league', 'reserve'], properties: { key: { type: 'string' }, code: { type: 'string' }, league: { type: 'string' }, reserve: { type: 'boolean' } } } } } },
      system: `Razvrstavaš nogometne klubove (naslovi članaka na engleskoj Wikipediji).
code: ako je to (seniorska momčad) jedan od ovih klubova, njegova šifra, inače "": ${Object.entries(CLUB_TITLES).map(([c, t]) => `${c}=${t[0]}`).join(', ')}.
league: u kojoj državnoj ligi/piramidi klub igra: en (engleska, uključujući velške klubove u engleskoj ligi), es, it, de, fr (uključujući Monaco), hr, tr, ru, us (SAD i Kanada – MLS, NASL, USL i ostale tamošnje lige), as (Azija: AFC lige – Kina, Japan, Koreja, Saudijska Arabija, Katar, UAE, Iran, Indija…; NE Australija), pt, nl, ili "other".
reserve: true za B-momčadi, rezerve, mlade (npr. Real Madrid Castilla, Barcelona Atlètic, Jong Ajax, U23).`,
      content: unknown.map((k) => `${k} :: ${labelOf.get(k) ?? k}`).join('\n'),
    });
    const rows = r.items
      .filter((x) => unknown.includes(x.key))
      .map((x) => ({ key: x.key, label: labelOf.get(x.key) ?? x.key, code: CLUB_CODES.includes(x.code) ? x.code : null, league: LEAGUES.includes(x.league) ? x.league : null, reserve: !!x.reserve, source: 'ai' }));
    if (rows.length) await db().from('club_map').upsert(rows, { onConflict: 'key', ignoreDuplicates: true });
    for (const x of rows) out.set(x.key, { code: x.code, league: x.league, reserve: x.reserve });
  }
  return out;
}

/** Profil s Wikipedije uz predmemoriju (7 dana). */
export async function cachedProfile(name: string): Promise<WikiProfile | null> {
  const key = nkey(name);
  const { data } = await db().from('player_wiki').select('data,fetched_at').eq('key', key).maybeSingle();
  if (data && Date.now() - new Date(data.fetched_at).getTime() < 7 * 86400000) return (data.data as WikiProfile | null) ?? null;
  const p = await wikiProfile(name, 1).catch(() => undefined);
  if (p === undefined) return (data?.data as WikiProfile | null) ?? null; // Wikipedija nedostupna – stari podaci
  await db().from('player_wiki').upsert({ key, title: p?.title ?? null, data: p, fetched_at: new Date().toISOString() }, { onConflict: 'key' });
  // drugi ključ (kratko ime) samo kad naslov nema pojašnjenje – „Luis Suárez (Colombian footballer)” ne smije zauzeti „Luis Suárez”
  if (p && !/\(/.test(p.title)) await db().from('player_wiki').upsert({ key: nkey(p.title.replace(/\s*\(.*\)$/, '')), title: p.title, data: p, fetched_at: new Date().toISOString() }, { onConflict: 'key' });
  return p;
}

const BALLON = ['Stanley Matthews', 'Alfredo Di Stéfano', 'Raymond Kopa', 'Luis Suárez (footballer, born 1935)', 'Omar Sívori', 'Josef Masopust', 'Lev Yashin', 'Denis Law', 'Eusébio', 'Bobby Charlton', 'Flórián Albert', 'George Best', 'Gianni Rivera', 'Gerd Müller', 'Johan Cruyff', 'Franz Beckenbauer', 'Oleg Blokhin', 'Allan Simonsen', 'Kevin Keegan', 'Karl-Heinz Rummenigge', 'Paolo Rossi', 'Michel Platini', 'Igor Belanov', 'Ruud Gullit', 'Marco van Basten', 'Lothar Matthäus', 'Jean-Pierre Papin', 'Roberto Baggio', 'Hristo Stoichkov', 'George Weah', 'Matthias Sammer', 'Ronaldo (Brazilian footballer)', 'Zinedine Zidane', 'Rivaldo', 'Luís Figo', 'Michael Owen', 'Pavel Nedvěd', 'Andriy Shevchenko', 'Ronaldinho', 'Fabio Cannavaro', 'Kaká', 'Cristiano Ronaldo', 'Lionel Messi', 'Luka Modrić', 'Karim Benzema', 'Rodri (footballer, born 1996)', 'Ousmane Dembélé'].map(nkey);

/** Osvojeno (ne finale/drugo mjesto) iz odjeljka Honours. */
export function trophiesFrom(honours: string[], title: string) {
  // samo retci „Natjecanje: godine” (bez individualnih nagrada tipa „FIFA World Cup Golden Ball”), bez drugog/trećeg mjesta
  // „FIFA World Cup: 1994, 2002; runner-up: 1998” → zadrži dio prije „;” (osvojeno), odbaci samo finale/mjesta
  const won = honours.map((l) => l.split(';')[0].trim()).filter((l) => !/runner|runners-up|second|third|fourth|finalist|semi|place/i.test(l));
  const has = (re: RegExp) => won.some((l) => re.test(l));
  const t: string[] = [];
  if (has(/^(UEFA Champions League|European Cup)\s*:/i)) t.push('ucl');
  if (has(/^FIFA World Cup\s*:/i)) t.push('wc');
  if (has(/^(UEFA European Championship|UEFA Euro \d{4}|European Championship|UEFA European Football Championship)\s*:/i)) t.push('euro');
  if (has(/^(UEFA Europa League|UEFA Cup)\s*:/i)) t.push('el');
  // Zlatna lopta samo s popisa dobitnika (u odlikovanjima se navode i plasmani)
  if (BALLON.includes(nkey(title))) t.push('ballon');
  return t;
}

export function positionCode(pos: string) {
  const first = pos.split(/[,/;]| and /)[0] ?? '';
  if (/goalkeeper/i.test(first)) return 'gk';
  if (/back|defender|sweeper|libero/i.test(first)) return 'def';
  return '';
}

export type Verified = { ok: true; title: string; tags: string[]; note?: string } | { ok: false; title?: string; reason: string; wiki?: string[]; wikidata?: string[]; tags?: string[] };

/**
 * Provjeri igrača za Bingo: Wikipedija (klubovi, liga, reprezentacija, pozicija, trofeji) + Wikidata (klubovi).
 * ok = oba izvora se slažu oko naših klubova.
 */
export async function verifyBingoPlayer(name: string, opts: { expectNat?: string; title?: string } = {}): Promise<Verified> {
  // title = točan naslov članka kad ime ima imenjake (npr. dva Luisa Suáreza)
  const p = await cachedProfile(opts.title ?? name);
  if (!p) return { ok: false, reason: 'Nema članka s infoboxom na Wikipediji' };
  const clubRows = p.clubs.filter((r) => r.link);
  const wdTitles = await wikidataTeams(p.title).catch(() => null);
  const clubTitles = [...clubRows.map((r) => r.link!), ...(wdTitles ?? []).filter((t) => !/national|under-\d|olympic/i.test(t))];
  const map = await mapClubs(clubTitles);
  const codesFrom = (titles: string[]) => [...new Set(titles.map((t) => map.get(nkey(t))).filter((x) => x && !x.reserve && x.code).map((x) => x!.code!))].sort();
  const wikiCodes = codesFrom(clubRows.map((r) => r.link!));
  const leagues = [...new Set(clubRows.map((r) => map.get(nkey(r.link!))?.league).filter((l): l is string => !!l && LEAGUES.includes(l)))];
  const nat = natCode(p.national) ?? null;
  const tags = [
    ...(nat ? [`nat:${nat}`] : []),
    ...wikiCodes.map((c) => `club:${c}`),
    ...leagues.map((l) => `lg:${l}`),
    ...trophiesFrom(p.honours, p.title),
    ...(positionCode(p.position) ? [positionCode(p.position)] : []),
  ];
  if (!nat) return { ok: false, title: p.title, reason: 'Reprezentacija nije prepoznata', tags };
  // zaštita od imenjaka: ako smo igraču ranije zapisali drugu reprezentaciju, vjerojatno je pronađen krivi članak
  if (opts.expectNat && opts.expectNat !== nat) return { ok: false, title: p.title, reason: `Možda krivi igrač (očekivano ${opts.expectNat}, članak kaže ${nat})`, tags };
  if (!wdTitles) return { ok: false, title: p.title, reason: 'Wikidata nema klubove za usporedbu', wiki: wikiCodes, tags };
  const wdCodes = codesFrom(wdTitles);
  if (wdCodes.join() !== wikiCodes.join()) return { ok: false, title: p.title, reason: 'Izvori se ne slažu oko klubova', wiki: wikiCodes, wikidata: wdCodes, tags };
  return { ok: true, title: p.title, tags };
}

/** Suigrači iz Wikipedije: isti klub (ili reprezentacija) u razdoblju koje se stvarno preklapa. null = ne zna se. */
export function teammates(a: WikiProfile, b: WikiProfile): { ok: boolean; via: string } | null {
  const span = (y: string): [number, number] | null => {
    const m = y.match(/(\d{4})\s*[–-]?\s*(\d{4})?/);
    if (!m) return null;
    const from = Number(m[1]);
    const to = /[–-]\s*$/.test(y) ? 2100 : Number(m[2] ?? m[1]);
    return [from, to];
  };
  let boundary = false;
  const check = (ra: CareerRow[], rb: CareerRow[], keyOf: (r: CareerRow) => string) => {
    for (const x of ra) {
      for (const y of rb) {
        if (!keyOf(x) || keyOf(x) !== keyOf(y)) continue;
        const sx = span(x.years);
        const sy = span(y.years);
        if (!sx || !sy) { boundary = true; continue; }
        const overlap = Math.min(sx[1], sy[1]) - Math.max(sx[0], sy[0]);
        if (overlap > 0 || (sx[0] === sx[1] && sy[0] === sy[1] && sx[0] === sy[0])) return `${x.club} ${Math.max(sx[0], sy[0])}–${Math.min(sx[1], sy[1]) === 2100 ? '' : Math.min(sx[1], sy[1])}`;
        if (overlap === 0) boundary = true;
      }
    }
    return null;
  };
  const club = check(a.clubs, b.clubs, (r) => nkey(r.link ?? r.club));
  if (club) return { ok: true, via: club };
  const nat = check(seniorNational(a.national), seniorNational(b.national), (r) => nkey(r.club));
  if (nat) return { ok: true, via: nat };
  // dodir u istoj godini (jedan otišao, drugi došao) – ne znamo pouzdano
  return boundary ? null : { ok: false, via: '' };
}
