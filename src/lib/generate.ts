import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { ai, MODELS } from './ai';
import { normalize } from './answers';
import { fullRecipe, learnFromFeedback, recordFeedback } from './learning';
import { editOne, pendingForEditor, pendingUpgrades, upgradeOne } from './editor';
import { factCheck } from './factcheck';
import { hideAnswerInImage } from './images';
import { careerPrompt, wikiCareer } from './wiki';
import { rateQuestions } from './quality';
import { createAdminClient } from './supabase/admin';
import { FORMATS, GEN_FORMATS, TOPICS } from './topics';

/** Koliko pitanja tjedni krug piše ukupno (raspoređeno po temama). Može se mijenjati u Vercelu. */
const WEEKLY_TOTAL = Math.min(160, Math.max(8, Number(process.env.GENERATOR_WEEKLY_TOTAL ?? 50)));
/** Koliko od toga nastaje istraživanjem na webu (vijesti, intervjui, priče o igračima) – najskuplji dio. */
const WEEKLY_NEWS = Math.min(40, Math.max(0, Number(process.env.GENERATOR_WEEKLY_NEWS ?? 14)));
/** Kad admin pokrene samo jednu temu. */
const SINGLE_TOPIC = 8;
/** Najviše pitanja u jednom AI pozivu (manji komadi = brže i bolje, idu paralelno). */
const CHUNK = 8;

const SOURCES = `Domaći: germanijak.hr (intervjui s našim igračima u Njemačkoj i bivšim legionarima), sportnet.hr, index.hr/sport, sportske.jutarnji.hr, 24sata.hr/sport, gol.dnevnik.hr, slobodnadalmacija.hr/sport, nogometplus.net, telesport.telegram.hr, klix.ba/sport, sport.ba, sportsport.ba, hns.family, nfsbih.ba.
Strani: bbc.com/sport, theguardian.com/football, 11freunde.de, kicker.de, transfermarkt (vijesti i povijest), marca.com, as.com, gazzetta.it, lequipe.fr, fourfourtwo.com, planetfootball.com („gdje su sada”, kultni igrači), uefa.com, fifa.com, en.wikipedia.org i hr.wikipedia.org.`;

/** Što svaka tema obuhvaća, da AI ne miješa (npr. Domaći nogomet = HR + BiH, Reprezentacije = samo Hrvatska). */
const TOPIC_SCOPE: Record<string, string> = {
  'Domaći nogomet': 'hrvatski i bosanskohercegovački klubovi i lige (HNL, Premijer liga BiH), igrači iz tih liga, te reprezentacija BiH',
  Reprezentacije: 'samo reprezentacija Hrvatske (sve generacije, SP/EP, kvalifikacije, izbornici)',
  'SP/EP': 'svjetska i europska prvenstva reprezentacija (sve zemlje)',
  'Europska natjecanja': 'Liga prvaka, Kup UEFA/Europa liga, Konferencijska liga, Kup pobjednika kupova',
  'Europske lige': 'Premier liga, La Liga, Serie A, Bundesliga, Ligue 1 i ostale europske lige',
  'Ostale lige': 'lige izvan Europe: MLS, Saudijska liga, Kina, Japan, Južna Amerika, Australija…',
  Povijest: 'nogometna povijest, rekordi, legende, Zlatna lopta, prekretnice; sve što nije vezano uz jednu ligu',
};

export class Cancelled extends Error {}

/** Dnevnik jednog pokretanja: redovi idu u bazu dok traje (admin ih gleda uživo), a zahtjev za prekid prekida i AI poziv u tijeku. */
class RunLog {
  lines: string[] = [];
  readonly abort = new AbortController();
  private timer: ReturnType<typeof setInterval> | null = null;
  private dirty = false;

  constructor(readonly runId: number, existing = '') {
    this.lines = existing ? existing.split('\n') : [];
  }

  /** Prekid na zahtjev admina ili kad se korak približi Vercelovom limitu. */
  signal(ms = 240_000) {
    return AbortSignal.any([this.abort.signal, AbortSignal.timeout(ms)]);
  }

  async flush() {
    await createAdminClient().from('generation_runs').update({ log: this.lines.join('\n'), heartbeat_at: new Date().toISOString() }).eq('id', this.runId);
    this.dirty = false;
  }

  start() {
    // svake 2 s: spremi nove redove i provjeri je li admin kliknuo Zaustavi
    this.timer = setInterval(() => void this.tick(), 2000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  add(line: string) {
    const t = new Date().toLocaleTimeString('hr-HR', { timeZone: 'Europe/Sarajevo', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    this.lines.push(`${t}  ${line}`);
    this.dirty = true;
  }

  async tick() {
    const admin = createAdminClient();
    this.dirty = false;
    await admin.from('generation_runs').update({ log: this.lines.join('\n'), heartbeat_at: new Date().toISOString() }).eq('id', this.runId);
    const { data } = await admin.from('generation_runs').select('cancel_requested').eq('id', this.runId).single();
    if (data?.cancel_requested && !this.abort.signal.aborted) {
      this.add('Zaustavljeno na tvoj zahtjev.');
      this.abort.abort();
    }
  }

  check() {
    if (this.abort.signal.aborted) throw new Cancelled();
  }
}

type Generated = {
  prompt: string;
  answer: string;
  accepted: string[];
  explanation: string;
  format: string;
  options: string[];
  correct_option: number;
  list_items: { answer: string; accepted: string[] }[];
  revealed_item: string;
  topics: string[];
  trick: string;
  difficulty: number;
  source_url: string;
  kind?: 'vijest' | 'znanje';
  lineup?: { title?: string; formation: string; players: { name: string; number?: number; hidden?: boolean }[] } | null;
  image_wiki?: string;
  image_url?: string;
  career_wiki?: string;
  columns?: { terms: string[]; solution: string; accepted?: string[] }[];
};

type PlanItem = { topic: string; n: number; news?: number };
/** Ručno pokretanje s uputom admina i/ili samo određenim vrstama pitanja. */
export type Custom = { prompt?: string; formats?: string[] };
/** Tema kad admin ne bira temu, a daje uputu ili vrste pitanja: AI sam bira temu za svako pitanje. */
const ANY = 'Sve teme';

/** Uravnoteži tjedni krug: svaka tema dobije svoj dio, a teme s manje pitanja u bazi malo više. */
export async function weeklyPlan(total = WEEKLY_TOTAL): Promise<PlanItem[]> {
  const { data } = await createAdminClient().from('questions').select('topics').eq('status', 'active');
  const count = new Map<string, number>(TOPICS.map((t) => [t, 0]));
  for (const q of data ?? []) for (const t of q.topics as string[]) count.set(t, (count.get(t) ?? 0) + 1);
  const rest = [...TOPICS];
  const budget = total;
  const w = rest.map((t) => 1 / Math.sqrt((count.get(t) ?? 0) + 10));
  const sum = w.reduce((a, b) => a + b, 0);
  const per = budget / rest.length;
  const plan: PlanItem[] = rest.map((t, i) => ({ topic: t as string, n: Math.max(4, Math.min(Math.ceil(per * 1.5), Math.round((budget * w[i]) / sum))) }));
  // istraživanje na webu: oko WEEKLY_NEWS ukupno, razmjerno temama (i Povijest – intervjui, „gdje su sada”)
  const all = plan.reduce((a, p) => a + p.n, 0) || 1;
  for (const p of plan) p.news = Math.min(p.n, Math.max(1, Math.round((WEEKLY_NEWS * p.n) / all)));
  return plan;
}

function clean(raw: Partial<Generated>, topic: string): Generated | null {
  if (!raw?.prompt || !raw?.answer) return null;
  const format = (FORMATS as readonly string[]).includes(raw.format ?? '') ? raw.format! : 'Otvoreno';
  const players = Array.isArray(raw.lineup?.players) ? raw.lineup.players.filter((p) => p?.name).map((p) => ({ name: String(p.name), number: Number(p.number), hidden: !!p.hidden })) : [];
  const formation = String(raw.lineup?.formation ?? '');
  const lineOk = players.length === 11 && /^\d(-\d){1,4}$/.test(formation) && formation.split('-').reduce((a, b) => a + Number(b), 0) === 10 && players.filter((p) => p.hidden).length >= 2 && players.filter((p) => p.hidden).length <= 3 && players.every((p) => Number.isInteger(p.number) && p.number! >= 1 && p.number! <= 99);
  if (format === 'Transfer put') return null;
  if (format === 'Postava' && !lineOk) return null;
  if (format === 'Slika' && !raw.image_wiki) return null;
  // nabrajanje: 3–7 stavki (8+ je preteško)
  if ((format === 'Nabrajanje' || format === 'Damoklov mač') && Array.isArray(raw.list_items) && (raw.list_items.length < 3 || raw.list_items.length > 7)) return null;
  const columns = Array.isArray(raw.columns) ? raw.columns.filter((c) => c?.solution && Array.isArray(c.terms) && c.terms.filter(Boolean).length === 4) : [];
  if (format === 'Asocijacija' && columns.length !== 4) return null;
  const topics = (raw.topics ?? []).filter((t) => (TOPICS as readonly string[]).includes(t));
  return {
    prompt: String(raw.prompt),
    answer: String(raw.answer),
    accepted: Array.isArray(raw.accepted) ? raw.accepted.map(String) : [],
    explanation: raw.explanation ? String(raw.explanation) : '',
    format,
    options: Array.isArray(raw.options) ? raw.options.map(String) : [],
    correct_option: typeof raw.correct_option === 'number' ? raw.correct_option : -1,
    list_items: Array.isArray(raw.list_items) ? raw.list_items.filter((x) => x?.answer).map((x) => ({ answer: String(x.answer), accepted: Array.isArray(x.accepted) ? x.accepted.map(String) : [] })) : [],
    revealed_item: raw.revealed_item ? String(raw.revealed_item) : '',
    topics: topic === ANY ? (topics.length ? topics : ['Povijest']) : topics.includes(topic) ? topics : [topic, ...topics],
    trick: raw.trick ? String(raw.trick) : '',
    difficulty: typeof raw.difficulty === 'number' ? raw.difficulty : 3,
    source_url: raw.source_url ? String(raw.source_url) : '',
    kind: raw.kind === 'vijest' ? 'vijest' : 'znanje',
    lineup: format === 'Postava' ? { title: raw.lineup?.title ? String(raw.lineup.title) : undefined, formation, players } : null,
    image_wiki: format === 'Slika' ? String(raw.image_wiki) : undefined,
    career_wiki: format === 'Karijera' ? String(raw.career_wiki || raw.answer) : undefined,
    ...(format === 'Asocijacija'
      ? {
          prompt: columns.map((c, k) => `${'ABCD'[k]}: ${c.terms.map((t) => String(t).trim()).join(' · ')}`).join('\n'),
          list_items: columns.map((c) => ({ answer: String(c.solution), accepted: Array.isArray(c.accepted) ? c.accepted.map(String) : [] })),
        }
      : {}),
    ...(format === 'Postava'
      ? {
          list_items: players.filter((p) => p.hidden).map((p) => ({ answer: p.name, accepted: [p.name.split(' ').at(-1)!].filter((x) => x !== p.name) })),
          answer: players.filter((p) => p.hidden).map((p) => p.name).join(', '),
        }
      : {}),
  };
}

/** Slobodna slika (Wikimedia Commons) za članak na Wikipediji – samo slobodne licence. Vraća URL ili razlog zašto nema. */
export async function wikiImage(title: string): Promise<{ urls: string[] } | { why: string }> {
  const whys: string[] = [];
  const urls: string[] = [];
  for (const lang of ['en', 'hr']) {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=1200&pilicense=free&titles=${encodeURIComponent(title)}`;
      const res = await fetch(url, { headers: { 'user-agent': 'DeLigtAkademija/1.0 (https://de-ligt-akademija.vercel.app; kviz trening)', 'api-user-agent': 'DeLigtAkademija/1.0' }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) {
        whys.push(`${lang}: HTTP ${res.status}`);
        continue;
      }
      const j = (await res.json()) as { query?: { pages?: { missing?: boolean; thumbnail?: { source?: string } }[] } };
      const page = j.query?.pages?.[0];
      if (!page || page.missing) {
        whys.push(`${lang}: nema članka`);
        continue;
      }
      const src = page.thumbnail?.source; // sličica u 1200 px je uvijek jpg/png, i kad je izvornik svg ili tif
      if (src) {
        urls.push(src.split('?')[0]);
        break;
      }
      whys.push(src ? `${lang}: format slike` : `${lang}: članak nema slobodnu glavnu sliku`);
    } catch (e) {
      whys.push(`${lang}: ${e instanceof Error ? e.message : 'greška'}`);
    }
  }
  // Wikipedija često nema slobodan grb u članku (moderni grbovi su zaštićeni), ali Wikimedia Commons ima starije
  // i jednostavne verzije grbova (javno dobro) – Commons drži samo slobodne slike
  try {
    urls.push(...(await commonsImages(title)));
    if (!urls.length) whys.push('commons: nema grba');
  } catch (e) {
    whys.push(`commons: ${e instanceof Error ? e.message : 'greška'}`);
  }
  return urls.length ? { urls: [...new Set(urls)].slice(0, 4) } : { why: whys.join(' · ') || 'nema slobodne slike' };
}

/** Pretraži Wikimedia Commons ("<klub> logo/crest") i vrati sličicu prvog grba čiji naziv odgovara klubu. */
async function commonsImages(title: string): Promise<string[]> {
  const name = title.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\b(F\.?C\.?|A\.?S\.?|U\.?S\.?|S\.?S\.?|A\.?C\.?|Calcio|S\.?p\.?A\.?|\d{4})\b/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!name) return [];
  const found: string[] = [];
  const words = normalize(name).split(' ').filter((w) => w.length > 2);
  const headers = { 'user-agent': 'DeLigtAkademija/1.0 (https://de-ligt-akademija.vercel.app; kviz trening)', 'api-user-agent': 'DeLigtAkademija/1.0' };
  for (const q of [`${name} logo`, `${name} crest`, `${name} badge`]) {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap|drawing`)}&prop=imageinfo&iiprop=url|mime&iiurlwidth=1200`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) continue;
    const j = (await res.json()) as { query?: { pages?: { title: string; index?: number; imageinfo?: { thumburl?: string; mime?: string }[] }[] } };
    const pages = (j.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    for (const p of pages) {
      const t = normalize(p.title);
      if (words.every((w) => t.includes(w)) && /logo|crest|badge|stemma|wappen|escudo|grb|emblem/i.test(p.title) && p.imageinfo?.[0]?.thumburl) found.push(p.imageinfo[0].thumburl.split('?')[0]);
    }
    if (found.length >= 3) break;
  }
  return found;
}

/** Sličnost dva teksta (trigrami, 0–1) – za duplikate unutar istog kruga. */
function trigrams(t: string) {
  const s = `  ${normalize(t)} `;
  const g = new Set<string>();
  for (let i = 0; i < s.length - 2; i++) g.add(s.slice(i, i + 3));
  return g;
}
function similarity(a: Set<string>, b: Set<string>) {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n || 1);
}

/** Stalni dio uputa za pisanje – isti za sve komade u krugu, pa ga Anthropic sprema u cache (plaća se ~10 % cijene). */
function writerSystem(recipe: string) {
  return `Ti pišeš pitanja za nogometni pub kviz ekipe „Ctrl Alt De Ligt” (Hrvatska/BiH). Pišeš na hrvatskom.

${recipe}

FORMATI (kako točno napisati svaki):
- Otvoreno: pitanje s pomoćnom činjenicom, jedan odgovor.
- ABC: "options": ["A) …","B) …","C) …","D) …"], "correct_option": indeks; jedan opcija je mamac.
- Tragovi: 3–4 traga u prompt, od težeg prema lakšem, svaki u svom redu.
- Karijera (tablica kao infobox na Wikipediji): izaberi igrača sa zanimljivim putem (puno klubova, egzotične postaje, balkanski putnik). "career_wiki": točan naslov njegovog članka na engleskoj Wikipediji; "prompt": "Karijera:" (tablicu s klubovima, nastupima, golovima i reprezentacijom aplikacija sama preuzme s Wikipedije, pa brojke ne pišeš ti).
- Postava: poznata utakmica (finale, polufinale, kultna utakmica). "lineup": {"title": "Hrvatska – Francuska, polufinale SP 1998.", "formation": "3-5-2", "players": 11 igrača {"name", "number" (broj na dresu u toj utakmici, obavezno za svih 11), "hidden"}: vratar prvi, pa obrana, vezni red, napad (svaki red slijeva nadesno gledano iz momčadi: lijevi bek / lijevo krilo PRVI, desni zadnji – suprotno od Wikipedije, koja kreće s desnim bekom), 2–3 igrača s "hidden": true – izbalansirano: barem jedan lakši (prepoznatljiv) i jedan teži, nikad samo najopskurniji}. Prompt npr. "Hrvatska u polufinalu SP-a 1998. protiv Francuske. Tko nedostaje u postavi?". answer i list_items popuni skrivenim igračima.
- Slika (kao na pub kvizu), dvije vrste; "image_wiki": točan naslov članka na engleskoj Wikipediji čija je glavna slika ono što se pokazuje. NIKAD fotografije osoba.
  · Grb kluba (najčešće): klub "srednje poznatosti" – ni velikan ni potpuni anonimac (npr. Samsunspor, Sirius, Carlisle United, južnoamerički klubovi srednjeg ranga, manji klubovi iz HR/BiH, Ukrajine, Skandinavije). Klubovi poput Parme, Werdera, Kaiserslauterna ili Alavésa su PRELAGANI. "image_wiki" = članak o klubu. Prompt je samo "Čiji je ovo grb?" – bez pomoćne činjenice. Odgovor = klub.
  · Stadion snimljen izvana/iz zraka: "image_wiki" = članak o stadionu. Odgovor NIJE ime stadiona nego klub koji tu igra ili grad. Prompt samo "Čiji je ovo stadion?" ili "U kojem je gradu ovaj stadion?".
  Ime u promptu nikad ne smije otkriti odgovor; ako je ime napisano na samoj slici (npr. u grbu), aplikacija ga sama zacrni.
- Damoklov mač / Nabrajanje: "list_items": sve točne stavke – NAJVIŠE 7 (najbolje 4–6, najmanje 3); kod Damoklovog mača "revealed_item" je jedna otkrivena (najopskurnija). Igrač s 10 klubova nije za Damoklov mač – suzi (npr. "klubovi u Italiji") ili izaberi drugog.
- Asocijacija (kao na pub kvizu): "columns": točno 4 stupca, svaki {"terms": [4 pojma, najteži prvi], "solution": "rješenje stupca", "accepted": []}; 4 rješenja stupaca zajedno vode do konačnog rješenja, koje je "answer" (manje poznat igrač). Rješenje stupca nikad nije napisano među njegovim pojmovima. 2–3 stupca su klubovi (ili reprezentacija) i pojmovi jasno vode do njih (stadion, grad, boje, legenda) – klubova je malo, pa svaki mora biti pogodljiv. 1–2 stupca su bočna veza koju ekipa zna ili može pogoditi bez posebnog znanja: igra riječi na ime iz svakodnevice ili pop-kulture (Ermin Zec ← „šuma”, Santa Cruz ← „križ”, Mac Allister ← „Sam u kući”, može i nešto blagdansko) ili općepoznata priča/nadimak (Pršo ← „automehaničar”, Kanu ← „srce”, Zamorano ← „plus” zbog dresa 1+8, Hagi ← „Karpati”). Nikad nišna trivijalnost koju znaju samo navijači jednog kluba ni statistička odrednica („najbrži gol”, „najbolji strijelac 2012.”). "prompt": "Asocijacija".

Na kraju vrati SAMO JSON niz između <pitanja> i </pitanja>. Svaki element:
{"prompt": "...", "answer": "...", "accepted": ["varijante: prezime, bez kvačica…"], "explanation": "kratki kontekst", "format": "${GEN_FORMATS.join('|')}", "options": [] , "correct_option": -1, "list_items": [], "revealed_item": "", "lineup": null, "image_wiki": "", "career_wiki": "", "columns": [], "topics": ["tema"], "trick": "kratko: kut pitanja", "difficulty": 1-5, "source_url": "https://...", "kind": "vijest|znanje"}`;
}

/**
 * Jedan komad pitanja za temu. "vijest": kreće od svježe vijesti (pretraga portala, najviše 3 pretrage).
 * "znanje": iz AI znanja, bez pretrage i bez razmišljanja – najjeftinije; provjera kvalitete kasnije hvata sumnjive.
 */
async function writeChunk(
  topic: string,
  n: number,
  mode: 'vijest' | 'znanje',
  focus: string,
  avoid: string,
  recipe: string,
  examples: string,
  log: RunLog,
  custom: Custom = {},
): Promise<Generated[]> {
  const today = new Date().toISOString().slice(0, 10);
  const task =
    mode === 'vijest'
      ? `Napiši ${n} pitanja nastala istraživanjem na webu (najviše 4 pretrage). Budi znatiželjan i raznolik – NE samo „vijesti ovog tjedna” i ne samo Dinamo/Hajduk:
- najviše jedno pitanje smije kretati od svježe vijesti (pa ide sloj dublje, nikad čista vijest);
- ostalo: sam se sjeti zanimljivog igrača, trenera ili priče iz teme pa ga ciljano potraži – intervju s bivšim igračem (npr. razgovor s nekadašnjim napadačem Wolfsburga na germanijak.hr), „gdje je sada”, obljetnica, neobičan transfer, anegdota iz svlačionice, rekord koji je upravo pao;
- pretrage neka budu konkretne (ime igrača + intervju/priča), na hrvatskom, njemačkom ili engleskom, a ne „vijesti prosinac”.
Iz pronađenog napravi pitanje po receptu, uz source_url članka. "kind": "vijest".

Gdje tražiti:
${SOURCES}`
      : `Napiši ${n} pitanja iz svog znanja o nogometu (najčešće 1994.–2015.): poznati trenuci, kultni igrači, transferi, rekordi, priče. Točnost je najvažnija: prije nego zapišeš pitanje, u razmišljanju provjeri svaku činjenicu (klubovi, godine, brojke, tko je zabio). Ako za bilo koju nisi potpuno siguran, makni je ili odaberi drugu priču – bolje manje činjenica nego jedna kriva. Kod Karijere samo izaberi igrača i napiši "career_wiki" – tablicu aplikacija preuzme s Wikipedije. "kind": "znanje".
${focus}`;
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `Danas je ${today}. ${
        topic === ANY
          ? `Tema: bilo koja od ovih – ${TOPICS.join(', ')}. U "topics" stavi onu (ili one) kojoj pitanje pripada.`
          : `Tema: „${topic}” (${TOPIC_SCOPE[topic] ?? topic}). "topics": ["${topic}"].`
      }
${custom.prompt ? `\nUPUTA ADMINA – najvažnije, vodi izbor priča, igrača i pretraga (recept i dalje vrijedi za stil i težinu). SVAKO pitanje mora odgovarati uputi; pitanje koje joj ne odgovara ne piši:\n${custom.prompt}\n` : ''}${custom.formats?.length ? `\nPiši SAMO ove vrste pitanja: ${custom.formats.join(', ')}.\n` : ''}
${task}

Primjeri pitanja koja ekipi odgovaraju (stil i težina):
${examples}

Već imamo ova pitanja iz ove teme – ne ponavljaj iste priče ni iste odgovore:
${avoid}`,
    },
  ];

  const system: Anthropic.TextBlockParam[] = [{ type: 'text', text: writerSystem(recipe), cache_control: { type: 'ephemeral' } }];
  let text = '';
  let stop = '';
  for (let turn = 0; turn < 3; turn++) {
    log.check();
    const stream = ai().messages.stream(
      {
        model: MODELS.extract,
        max_tokens: mode === 'znanje' ? 48000 : 24000,
        system,
        messages,
        ...(mode === 'vijest'
          ? { thinking: { type: 'adaptive' as const }, output_config: { effort: 'low' as const }, tools: [{ type: 'web_search_20250305' as const, name: 'web_search' as const, max_uses: 4 }] }
          : { thinking: { type: 'adaptive' as const }, output_config: { effort: 'medium' as const } }),
      },
      { signal: log.signal() },
    );
    stream.on('contentBlock', (b) => {
      if (b.type === 'server_tool_use') {
        const q = (b.input as { query?: string })?.query;
        if (q) log.add(`   🔎 ${q}`);
      }
    });
    const res = await stream.finalMessage();
    text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    stop = res.stop_reason ?? '';
    const u = res.usage;
    if (u) usage.add(u);
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content });
  }

  const raw = text.match(/<pitanja>([\s\S]*?)<\/pitanja>/)?.[1] ?? text.match(/\[\s*\{[\s\S]*\}\s*\]/)?.[0];
  if (!raw) {
    log.add(`   ${mode}: nije vratio pitanja (stop_reason: ${stop}).`);
    return [];
  }
  try {
    const all = JSON.parse(raw) as Partial<Generated>[];
    const list = all
      .map((q) => clean({ ...q, kind: mode }, topic))
      .filter((q): q is Generated => !!q)
      .filter((q) => !custom.formats?.length || custom.formats.includes(q.format));
    const bad = all.filter((q) => !clean({ ...q, kind: mode }, topic)).map((q) => q.format ?? '?');
    if (bad.length) log.add(`   ${mode}: ${bad.length} neispravno složeno (${bad.join(', ')}) – izbačeno.`);
    return list;
  } catch {
    log.add(`   ${mode}: odgovor nije ispravan JSON.`);
    return [];
  }
}

/** Zbroj potrošenih tokena u jednom koraku (za dnevnik – da se vidi koliko krug košta). */
const usage = {
  input: 0,
  cached: 0,
  output: 0,
  searches: 0,
  add(u: Anthropic.Usage) {
    this.input += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
    this.cached += u.cache_read_input_tokens ?? 0;
    this.output += u.output_tokens ?? 0;
    this.searches += u.server_tool_use?.web_search_requests ?? 0;
  },
  reset() {
    this.input = this.cached = this.output = this.searches = 0;
  },
};

/** Popis postojećih pitanja iz teme ("odgovor — početak pitanja"), da AI ne piše iste priče. */
async function topicContext(topic: string, extra: Generated[]): Promise<string> {
  let query = createAdminClient().from('questions').select('prompt,answer').in('status', ['active', 'draft', 'flagged']);
  if (topic !== ANY) query = query.contains('topics', [topic]);
  const { data } = await query.order('id', { ascending: false }).limit(topic === ANY ? 200 : 120);
  const rows = [...(data ?? []), ...extra.map((q) => ({ prompt: q.prompt, answer: q.answer }))];
  return rows.map((q) => `- ${String(q.answer).slice(0, 40)} — ${String(q.prompt).replace(/\s+/g, ' ').slice(0, 60)}`).join('\n') || '(još ništa)';
}

async function styleExamples(topic?: string): Promise<string> {
  const admin = createAdminClient();
  let good = admin.from('questions').select('prompt,answer').eq('status', 'active').in('origin', ['manual', 'generated']).eq('quality->>verdict', 'ok');
  if (topic) good = good.contains('topics', [topic]);
  const [{ data: refs }, { data: goodRows }] = await Promise.all([
    admin.from('reference_questions').select('prompt,answer').order('created_at', { ascending: false }).limit(40),
    good.order('id', { ascending: false }).limit(30),
  ]);
  const pick = <T,>(a: T[] | null, n: number) => [...(a ?? [])].sort(() => Math.random() - 0.5).slice(0, n);
  const lines = [
    ...pick(refs, 5).map((q) => `[s kviza] ${q.prompt} → ${q.answer}`),
    ...pick(goodRows, 8).map((q) => `[ekipi taman] ${q.prompt} → ${q.answer}`),
  ];
  return lines.join('\n') || '(još nema primjera)';
}

/** Zapiši novo pokretanje. Vraća null ako jedno već radi. */
export async function startRun(trigger: 'cron' | 'manual', onlyTopic?: string, custom: Custom & { count?: number } = {}): Promise<number | null> {
  const admin = createAdminClient();
  // pokretanje koje se 20 min nije javilo i nitko ga nije nastavio smatra se mrtvim
  const { data: dead } = await admin
    .from('generation_runs')
    .update({ status: 'failed', finished_at: new Date().toISOString() })
    .eq('status', 'running')
    .lt('heartbeat_at', new Date(Date.now() - 20 * 60_000).toISOString())
    .select('id,log');
  for (const d of dead ?? []) {
    await admin.from('generation_runs').update({ log: `${d.log ?? ''}\nPrekinuto: korak se nije javio 20 minuta.` }).eq('id', d.id);
  }
  const { count } = await admin.from('generation_runs').select('id', { count: 'exact', head: true }).eq('status', 'running');
  if (count) return null;
  const topicOk = !!onlyTopic && (TOPICS as readonly string[]).includes(onlyTopic);
  const isCustom = !!custom.prompt?.trim() || !!custom.formats?.length;
  const howMany = Math.min(60, Math.max(1, custom.count ?? (topicOk ? SINGLE_TOPIC : 16)));
  // uputa admina / samo neke vrste pitanja: jedan zadatak (AI sam bira teme), osim ako je izabrana tema
  const plan: PlanItem[] = topicOk ? [{ topic: onlyTopic!, n: howMany }] : isCustom ? splitPlan(howMany) : await weeklyPlan();
  const state = { plan, index: 0, generated: [], custom: isCustom ? { prompt: custom.prompt?.trim() || undefined, formats: custom.formats?.length ? custom.formats : undefined } : undefined };
  const { data } = await admin.from('generation_runs').insert({ trigger, stage: 'learn', log: '', state }).select('id').single();
  return data?.id ?? null;
}

type Stage = 'learn' | 'topic' | 'finish' | 'cleanup';
type State = { plan?: PlanItem[]; index?: number; generated?: Generated[]; cleaned?: number[]; custom?: Custom };

/** Uputa bez teme: komadi po najviše 12 pitanja pod "Sve teme" (svaki komad svoj korak). */
function splitPlan(count: number): PlanItem[] {
  const parts = Math.ceil(count / 12);
  return Array.from({ length: parts }, (_, k) => ({ topic: ANY, n: Math.floor(count / parts) + (k < count % parts ? 1 : 0) }));
}

/**
 * Jedan korak generatora (svaki u svom pozivu funkcije jer Vercel jedan poziv prekida nakon 5 min):
 * učenje → jedna tema po koraku → provjera i spremanje. Vraća true ako ima još koraka.
 */
export async function runStage(runId: number): Promise<boolean> {
  const admin = createAdminClient();
  const { data: run } = await admin.from('generation_runs').select('status,stage,state,log,cancel_requested').eq('id', runId).single();
  if (!run || run.status !== 'running') return false;

  const log = new RunLog(runId, run.log ?? '');
  const state = (run.state ?? {}) as State;
  const plan = state.plan ?? [];
  const finish = async (status: 'done' | 'failed' | 'cancelled', active = 0, draft = 0) => {
    log.stop();
    await admin
      .from('generation_runs')
      .update({ status, finished_at: new Date().toISOString(), added_active: active, added_draft: draft, log: log.lines.join('\n'), state: { plan } })
      .eq('id', runId);
    return false;
  };
  const next = async (stage: Stage, patch: State = {}) => {
    log.stop();
    await admin.from('generation_runs').update({ stage, state: { ...state, ...patch }, log: log.lines.join('\n'), heartbeat_at: new Date().toISOString() }).eq('id', runId);
    return true;
  };

  if (run.cancel_requested) {
    log.add('Zaustavljeno na tvoj zahtjev.');
    return finish('cancelled');
  }
  await admin.from('generation_runs').update({ heartbeat_at: new Date().toISOString() }).eq('id', runId);
  log.start();

  try {

    switch ((run.stage === 'research' || run.stage === 'form' ? 'topic' : run.stage) as Stage) {
      case 'learn': {
        const total = plan.reduce((a, p) => a + p.n, 0);
        log.add(`Kreće krug: ${total} pitanja kroz ${plan.length} ${plan.length === 1 ? 'temu' : 'tema'}.`);
        log.add(`   ${plan.map((p) => `${p.topic} ${p.n}`).join(' · ')}`);
        log.add('Učim iz novih prijava i izmjena…');
        await log.flush();
        try {
          const l = await learnFromFeedback();
          if (l) log.add(`   ${l.learned ? `${l.learned} novih povratnih informacija: ` : ''}${l.summary}`);
        } catch (e) {
          log.add(`   Učenje preskočeno (${e instanceof Error ? e.message : 'greška'}).`);
        }
        // usput tiho ocijeni starija pitanja koja još nemaju AI ocjenu (do 20 po krugu)
        const { data: unrated } = await admin.from('questions').select('id,prompt,answer,format,explanation').in('status', ['active', 'draft']).is('quality', null).limit(20);
        if (unrated?.length) {
          const ratings = await rateQuestions(unrated);
          let n = 0;
          for (let i = 0; i < unrated.length; i++) {
            if (!ratings[i]) continue;
            await admin.from('questions').update({ quality: ratings[i] }).eq('id', unrated[i].id);
            n++;
          }
          if (n) log.add(`   Usput ocijenjeno ${n} starijih pitanja bez AI ocjene.`);
        }
        return next('topic', { index: 0 });
      }
      case 'topic': {
        const i = state.index ?? 0;
        const item = plan[i];
        if (!item) return next('finish');
        const news = item.news ?? Math.min(3, Math.max(1, Math.round(item.n / 4)));
        log.add(`[${i + 1}/${plan.length}] ${item.topic} – pišem ${item.n} pitanja (${news} istraživanjem na webu, ${item.n - news} iz znanja)…`);
        await log.flush();
        const custom = state.custom ?? {};
        if (i === 0 && (custom.prompt || custom.formats)) log.add(`   ${custom.prompt ? `Uputa: „${custom.prompt.slice(0, 200)}”` : ''}${custom.prompt && custom.formats ? ' · ' : ''}${custom.formats ? `Samo: ${custom.formats.join(', ')}` : ''}`);
        const [recipe, examples, avoid] = await Promise.all([
          fullRecipe(),
          styleExamples(item.topic === ANY ? undefined : item.topic),
          topicContext(item.topic, (state.generated ?? []).filter((q) => item.topic === ANY || q.topics.includes(item.topic))),
        ]);
        // komadi idu paralelno: jedan s vijestima (pretraga) + komadi iz znanja s različitim fokusom, da se ne preklapaju
        const FOCUS = custom.formats?.length ? ['Razdoblje 1994.–2005.', 'Razdoblje 2005.–2016.', 'Manje poznate, ali pamtljive priče, bilo koje razdoblje do danas.'] : [
          'Fokus: formati Karijera, Postava (prvih 11, s brojevima dresova) i Slika, plus koje Otvoreno. Razdoblje 1994.–2005.',
          'Fokus: Otvoreno, ABC s mamcem, Tragovi, Damoklov mač. Razdoblje 2005.–2016.',
          'Fokus: Otvoreno, Asocijacija, Nabrajanje, Karijera. Manje poznate, ali pamtljive priče, bilo koje razdoblje do danas.',
        ];
        const know = item.n - news;
        usage.reset();
        let results: PromiseSettledResult<Generated[]>[];
        if (custom.prompt) {
          // uska uputa: paralelni komadi bi pisali iste priče – web pa znanje jedno za drugim, drugi zna što je prvi napisao
          results = [];
          const web = news > 0 ? await Promise.allSettled([writeChunk(item.topic, news, 'vijest', '', avoid, recipe, examples, log, custom)]) : [];
          results.push(...web);
          const taken = web.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).map((q) => `- ${q.answer} — ${q.prompt.replace(/\s+/g, ' ').slice(0, 60)}`);
          if (know > 0) results.push(...(await Promise.allSettled([writeChunk(item.topic, know, 'znanje', '', [avoid, ...taken].join('\n'), recipe, examples, log, custom)])));
        } else {
          const parts = Math.max(1, Math.ceil(know / CHUNK));
          const jobs: Promise<Generated[]>[] = [];
          if (news > 0) jobs.push(writeChunk(item.topic, news, 'vijest', '', avoid, recipe, examples, log, custom));
          for (let k = 0; k < parts && know > 0; k++) {
            const size = Math.floor(know / parts) + (k < know % parts ? 1 : 0);
            jobs.push(writeChunk(item.topic, size, 'znanje', FOCUS[k % FOCUS.length], avoid, recipe, examples, log, custom));
          }
          results = await Promise.allSettled(jobs);
        }
        log.check();
        const got: Generated[] = [];
        for (const r of results) {
          if (r.status === 'fulfilled') got.push(...r.value);
          // jedan komad koji zapne ne ruši temu
          else log.add(`   Komad preskočen: ${r.reason instanceof Error ? (r.reason.name === 'TimeoutError' ? 'trajalo predugo' : r.reason.message) : 'greška'}.`);
        }
        const special = got.filter((q) => ['Karijera', 'Postava', 'Slika'].includes(q.format)).length;
        log.add(`   Napisano ${got.length} (${got.filter((q) => q.kind === 'vijest').length} s weba, ${special} karijera/postava/slika).`);
        log.add(`   Tokeni: ${Math.round(usage.input / 1000)}k ulaz, ${Math.round(usage.cached / 1000)}k iz cachea, ${Math.round(usage.output / 1000)}k izlaz, ${usage.searches} pretraga.`);
        const generated = [...(state.generated ?? []), ...got];
        return i + 1 < plan.length ? next('topic', { index: i + 1, generated }) : next('finish', { index: i + 1, generated });
      }
      case 'finish': {
        const all = state.generated ?? [];
        log.add(`Provjeravam duplikate (${all.length} napisanih)…`);
        await log.flush();
        // 1) unutar kruga: isti odgovor + sličan tekst, ili jako sličan tekst
        const kept: { q: Generated; g: Set<string> }[] = [];
        let inRun = 0;
        for (const q of all) {
          const g = trigrams(q.prompt);
          // slikovna pitanja imaju isti kratki tekst ("Čiji je ovo grb?") – za njih je duplikat samo isti odgovor
          const dup = kept.some((k) => {
            if (q.format === 'Slika' || k.q.format === 'Slika') return q.format === k.q.format && normalize(k.q.answer) === normalize(q.answer);
            const sim = similarity(g, k.g);
            return sim > 0.5 || (sim > 0.25 && normalize(k.q.answer) === normalize(q.answer));
          });
          if (dup) inRun++;
          else kept.push({ q, g });
        }
        // 2) protiv baze: Postgres trigram sličnost (pg_trgm)
        const fresh: Generated[] = [];
        let inDb = 0;
        for (let k = 0; k < kept.length; k += 10) {
          const batch = kept.slice(k, k + 10);
          const checks = await Promise.all(batch.map(({ q }) => admin.rpc('similar_questions', { p_prompt: q.prompt, p_answer: q.answer })));
          batch.forEach(({ q }, j) => {
            const rows = (checks[j].data ?? []) as { id: number; sim: number; same_answer: boolean; answer: string }[];
            // slike: duplikat je samo isti odgovor (isti klub/stadion već postoji kao slika)
            const hit = q.format === 'Slika' ? rows.find((r) => r.same_answer && r.sim > 0.6) : rows.find((r) => r.sim > 0.5 || (r.same_answer && r.sim > 0.25));
            if (hit) {
              inDb++;
              log.add(`   ✕ duplikat #${hit.id} (${Math.round(hit.sim * 100)} %): ${q.answer}`);
            } else fresh.push(q);
          });
        }
        log.add(`Duplikata: ${inRun} unutar kruga, ${inDb} već u bazi. Ostaje ${fresh.length}.`);
        if (!fresh.length) return next('cleanup', { generated: [] });

        // slike: samo slobodne slike s Wikimedia Commonsa; ako se na slici čita odgovor (ime u grbu), zacrni ga; bez slike pitanje otpada
        const pics = fresh.filter((q) => q.format === 'Slika');
        if (pics.length) {
          await Promise.all(
            pics.map(async (q, k) => {
              const r = await wikiImage(q.image_wiki ?? '');
              if (!('urls' in r)) return log.add(`   ✕ slika „${q.image_wiki}”: ${r.why}`);
              const expect = /grb/i.test(q.prompt) ? 'grb' : /stadion/i.test(q.prompt) ? 'stadion' : undefined;
              const why: string[] = [];
              // probaj kandidate redom (Wikipedija, pa Commons) dok jedan ne prođe provjeru
              for (const [c, url] of r.urls.entries()) {
                try {
                  const h = await hideAnswerInImage(url, q.answer, `run${runId}-${k}-${c}`, expect);
                  if ('rejected' in h) {
                    why.push(h.rejected);
                    continue;
                  }
                  q.image_url = h.url;
                  if (h.masked) log.add(`   ▮ slika „${q.image_wiki}”: ime na slici zacrnjeno`);
                  return;
                } catch (e) {
                  why.push(e instanceof Error ? e.message : 'greška');
                }
              }
              log.add(`   ✕ slika „${q.image_wiki}”: ${[...new Set(why)].join(' · ')}`);
            }),
          );
          const missing = pics.filter((q) => !q.image_url);
          for (const q of missing) fresh.splice(fresh.indexOf(q), 1);
          log.add(`Slike: ${pics.length - missing.length} pronađeno${missing.length ? `, ${missing.length} bez slobodne slike (izbačeno)` : ''}.`);
        }

        // karijere: tablicu (klubovi, nastupi, golovi, reprezentacija) uzmi s Wikipedije – točne brojke bez AI tokena
        const careers = fresh.filter((q) => q.format === 'Karijera');
        if (careers.length) {
          await Promise.all(
            careers.map(async (q) => {
              try {
                const c = await wikiCareer(q.career_wiki || q.answer);
                if (c) {
                  q.prompt = careerPrompt(c);
                  q.source_url = `https://en.wikipedia.org/wiki/${encodeURIComponent(c.title.replace(/ /g, '_'))}`;
                } else q.prompt = '';
              } catch {
                q.prompt = '';
              }
            }),
          );
          const bad = careers.filter((q) => !q.prompt);
          for (const q of bad) fresh.splice(fresh.indexOf(q), 1);
          log.add(`Karijere s Wikipedije: ${careers.length - bad.length}${bad.length ? `, ${bad.length} bez infoboxa (izbačeno: ${bad.map((q) => q.answer).join(', ')})` : ''}.`);
        }

        log.add(`Provjera činjenica (${fresh.length} pitanja)…`);
        await log.flush();
        const facts = await factCheck(fresh, log.signal());
        log.check();
        const verified = new Set(fresh.filter((_, k) => facts[k]));
        for (let k = fresh.length - 1; k >= 0; k--) {
          const f = facts[k];
          const q = fresh[k];
          if (!f) continue;
          if (f.verdict !== 'tocno') void recordFeedback({ source: 'ai_factcheck', note: f.problem, before: { prompt: q.prompt, answer: q.answer, format: q.format }, after: f.verdict === 'ispravljeno' ? { prompt: f.prompt, answer: f.answer, format: q.format } : null, aiAction: f.verdict === 'netocno' ? 'izbačeno' : 'ispravljeno' });
          if (f.verdict === 'netocno') {
            log.add(`   ✕ netočno, izbačeno: ${q.answer} – ${f.problem}`);
            fresh.splice(k, 1);
          } else if (f.verdict === 'ispravljeno') {
            log.add(`   ✎ ispravljeno: ${q.answer} – ${f.problem}`);
            q.prompt = f.prompt || q.prompt;
            q.answer = f.answer || q.answer;
            q.explanation = f.explanation || q.explanation;
          }
        }
        const unchecked = facts.filter((f) => !f).length;
        log.add(`   Točno: ${facts.filter((f) => f?.verdict === 'tocno').length}, ispravljeno: ${facts.filter((f) => f?.verdict === 'ispravljeno').length}, izbačeno: ${facts.filter((f) => f?.verdict === 'netocno').length}${unchecked ? `, neprovjereno: ${unchecked}` : ''}.`);
        if (!fresh.length) return next('cleanup', { generated: [] });

        log.add('AI provjera kvalitete (stil i težina)…');
        await log.flush();
        const chunks: Generated[][] = [];
        for (let k = 0; k < fresh.length; k += 15) chunks.push(fresh.slice(k, k + 15));
        const ratings = (await Promise.all(chunks.map((c) => rateQuestions(c.map((q) => ({ ...q, prompt: q.format === 'Postava' && q.lineup ? `${q.prompt}\nPostava (${q.lineup.title ?? ''} ${q.lineup.formation}): ${q.lineup.players.map((p) => `${p.number ?? '?'} ${p.hidden ? `[${p.name}]` : p.name}`).join(', ')}` : q.prompt })))))).flat();
        log.check();
        const rows = fresh.map((q, i) => {
          // u trening samo ako je prošlo provjeru činjenica i stil je u redu; Haikuovo "sumnjivo" ne poništava jaču provjeru činjenica
          const v = ratings[i]?.verdict;
          // kad je admin dao uputu, on je odlučio što želi (npr. grbove Serie B) – stil/težina tada ne zaustavlja pitanje, samo činjenice
          const adminAsked = !!state.custom?.prompt;
          const ok = verified.has(q) && (v === 'ok' || v === 'sumnjivo' || (adminAsked && !!v));
          if (adminAsked && v && v !== 'ok' && ratings[i]) ratings[i] = { ...ratings[i]!, verdict: 'ok', note: `Po uputi admina (AI ocjena bila: ${v}).` };
          if (v === 'sumnjivo' && ratings[i]) ratings[i] = { ...ratings[i]!, verdict: 'ok', note: 'Činjenice potvrdila jača provjera.' };
          let host = 'Izvor';
          try {
            host = new URL(q.source_url).hostname.replace(/^www\./, '');
          } catch {}
          log.add(`${ok ? '✓ spremno za pregled' : `→ nacrt s oznakom (${!verified.has(q) ? 'činjenice neprovjerene' : (ratings[i]?.verdict ?? 'neocijenjeno')})`}: ${q.answer} – ${q.prompt.replace(/\s+/g, ' ').slice(0, 80)}…`);
          return {
            prompt: q.prompt,
            answer: q.answer,
            accepted: q.accepted.filter((a) => normalize(a) !== normalize(q.answer)),
            explanation: q.explanation || null,
            format: q.format,
            options: q.format === 'ABC' && q.options.length ? q.options : null,
            correct_option: q.format === 'ABC' && q.correct_option >= 0 ? q.correct_option : null,
            list_items: q.list_items.length ? q.list_items : null,
            revealed_item: q.revealed_item || null,
            needs_full_name: false,
            topics: q.topics.length ? q.topics : ['Povijest'],
            trick: q.trick || null,
            difficulty: Math.min(5, Math.max(1, q.difficulty || 3)),
            source_url: q.source_url || null,
            image_url: q.image_url ?? null,
            lineup: q.lineup ?? null,
            source_label: host.includes('wikipedia') ? 'Wikipedia' : host,
            verified: false,
            // ništa od AI-ja ne ide samo u trening: sve je nacrt dok ga admin ne pregleda
            status: 'draft',
            published_at: null,
            origin: 'generated',
            generation_run_id: runId,
            quality: ratings[i],
          };
        });
        const { error } = await admin.from('questions').insert(rows);
        if (error) {
          log.add(`Greška pri spremanju: ${error.message}`);
          return finish('failed');
        }
        const clean = rows.filter((r) => r.quality?.verdict === 'ok').length;
        log.add(`Spremljeno ${rows.length} nacrta za pregled (${clean} bez oznake, ${rows.length - clean} ide AI uredniku).`);
        return next('cleanup', { generated: [] });
      }
      case 'cleanup': {
        // AI urednik: sva pitanja s oznakom (nova i stara) preradi, provjeri ili makni – po 8 u koraku dok ih ima
        const cleaned = state.cleaned ?? [];
        const batch = await pendingForEditor(cleaned, 8);
        if (batch.length) {
          if (!cleaned.length) log.add('AI urednik: pitanja s oznakom (prelagano, preteško, suho, provjeri točnost)…');
          await log.flush();
          const res = await Promise.allSettled(batch.map((q) => editOne(q)));
          log.check();
          res.forEach((r, k) => log.add(`   ${r.status === 'fulfilled' ? r.value : `? #${batch[k].id}: ${r.reason instanceof Error ? r.reason.message : 'greška'}`}`));
          return next('cleanup', { cleaned: [...cleaned, ...batch.map((q) => q.id)] });
        }
        // stari formati: Transfer put → Karijera, Postava bez brojeva dresova → dodaj brojeve
        const old = await pendingUpgrades(cleaned, 8);
        if (old.length) {
          log.add('Prevodim stara pitanja u nove formate (karijera s brojkama, postava s brojevima dresova)…');
          await log.flush();
          const res = await Promise.allSettled(old.map((q) => upgradeOne(q)));
          log.check();
          res.forEach((r, k) => log.add(`   ${r.status === 'fulfilled' ? r.value : `? #${old[k].id}: ${r.reason instanceof Error ? r.reason.message : 'greška'}`}`));
          return next('cleanup', { cleaned: [...cleaned, ...old.map((q) => q.id)] });
        }
        const { data: mine } = await admin.from('questions').select('status').eq('generation_run_id', runId);
        const left = (mine ?? []).filter((r) => r.status === 'draft').length;
        log.add(`Gotovo: ${left} novih pitanja čeka tvoj pregled u Bazi pitanja (Nacrt)${cleaned.length ? `; urednik obradio ${cleaned.length} pitanja s oznakom (izmjene aktivnih su prijedlozi)` : ''}.`);
        return finish('done', 0, left);
      }
      default:
        return finish('failed');
    }
  } catch (e) {
    if (e instanceof Cancelled || log.abort.signal.aborted) {
      if (!log.lines.at(-1)?.includes('Zaustavljeno')) log.add('Zaustavljeno na tvoj zahtjev.');
      return finish('cancelled');
    }
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || /timed? ?out|abort/i.test(e.message));
    log.add(timedOut ? 'Korak je trajao predugo (preko 4 min) – prekinuto.' : `Greška: ${e instanceof Error ? e.message : String(e)}`);
    console.error('Generator nije uspio', e);
    return finish('failed');
  }
}

/** Pokreni sljedeći korak kao zaseban poziv (svoj limit od 5 min). Odgovor stiže odmah, posao teče u pozadini. */
export async function kickStage(origin: string, runId: number) {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error('Nedostaje CRON_SECRET');
  let last = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${origin}/api/generator/korak`, {
        method: 'POST',
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        body: JSON.stringify({ runId }),
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) return;
      last = `HTTP ${res.status}`;
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  console.error(`Generator: sljedeći korak nije pokrenut (${last})`);
  throw new Error(`Sljedeći korak nije pokrenut (${last})`);
}

/**
 * Ako se korak nije javio 2 minute (npr. Vercel je izgubio poziv između koraka), nastavi od zadnjeg spremljenog koraka.
 * Poziva ga admin stranica dok prati generator, pa zaglavljeni krug sam krene dalje.
 */
export async function resumeIfStalled(runId: number, origin: string): Promise<boolean> {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 120_000).toISOString();
  // "zauzmi" krug pomicanjem otkucaja, da ga dva preglednika ne nastave dvaput
  const { data } = await admin
    .from('generation_runs')
    .update({ heartbeat_at: new Date().toISOString() })
    .eq('id', runId)
    .eq('status', 'running')
    .lt('heartbeat_at', cutoff)
    .select('id,log');
  if (!data?.length) return false;
  const t = new Date().toLocaleTimeString('hr-HR', { timeZone: 'Europe/Sarajevo', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  await admin.from('generation_runs').update({ log: `${data[0].log ?? ''}\n${t}  Korak je zapeo – nastavljam od zadnjeg spremljenog.` }).eq('id', runId);
  await kickStage(origin, runId);
  return true;
}
