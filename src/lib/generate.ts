import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { ai, MODELS } from './ai';
import { normalize } from './answers';
import { fullRecipe, learnFromFeedback } from './learning';
import { rateQuestions } from './quality';
import { createAdminClient } from './supabase/admin';
import { FORMATS, TOPICS } from './topics';

/** Koliko pitanja tjedni krug piše ukupno (raspoređeno po temama). Može se mijenjati u Vercelu. */
const WEEKLY_TOTAL = Math.min(80, Math.max(8, Number(process.env.GENERATOR_WEEKLY_TOTAL ?? 40)));
/** Kad admin pokrene samo jednu temu. */
const SINGLE_TOPIC = 8;

const SOURCES = `Domaći portali: index.hr/sport, sportske.jutarnji.hr, sportnet.hr, 24sata.hr/sport, gol.dnevnik.hr, slobodnadalmacija.hr/sport, klix.ba/sport, sport.ba, sportsport.ba, hns.family, nfsbih.ba.
Strani: bbc.com/sport, theguardian.com/football, uefa.com, fifa.com, marca.com, kicker.de, gazzetta.it, lequipe.fr, transfermarkt, en.wikipedia.org (i hr.wikipedia.org).`;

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
};

type PlanItem = { topic: string; n: number };

/** Uravnoteži tjedni krug: svaka tema dobije svoj dio, a teme s manje pitanja u bazi malo više. */
export async function weeklyPlan(total = WEEKLY_TOTAL): Promise<PlanItem[]> {
  const { data } = await createAdminClient().from('questions').select('topics').eq('status', 'active');
  const count = new Map<string, number>(TOPICS.map((t) => [t, 0]));
  for (const q of data ?? []) for (const t of q.topics as string[]) count.set(t, (count.get(t) ?? 0) + 1);
  const rest = [...TOPICS];
  const budget = total;
  const w = rest.map((t) => 1 / Math.sqrt((count.get(t) ?? 0) + 10));
  const sum = w.reduce((a, b) => a + b, 0);
  const plan = rest.map((t, i) => ({ topic: t as string, n: Math.max(3, Math.min(10, Math.round((budget * w[i]) / sum))) }));
  return plan;
}

function clean(raw: Partial<Generated>, topic: string): Generated | null {
  if (!raw?.prompt || !raw?.answer) return null;
  const format = (FORMATS as readonly string[]).includes(raw.format ?? '') && raw.format !== 'Slika' && raw.format !== 'Postava' ? raw.format! : 'Otvoreno';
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
    topics: topics.includes(topic) ? topics : [topic, ...topics],
    trick: raw.trick ? String(raw.trick) : '',
    difficulty: typeof raw.difficulty === 'number' ? raw.difficulty : 3,
    source_url: raw.source_url ? String(raw.source_url) : '',
    kind: raw.kind === 'vijest' ? 'vijest' : 'znanje',
  };
}

/**
 * Jedna tema: AI piše n pitanja. Otprilike trećina kreće od svježih vijesti (traži po portalima),
 * a ostalo iz njegova znanja o nogometu, uz provjeru činjenica pretragom kad nije potpuno siguran.
 */
async function writeTopic(topic: string, n: number, avoid: string[], recipe: string, examples: string, log: RunLog): Promise<Generated[]> {
  const today = new Date().toISOString().slice(0, 10);
  const news = topic === 'Povijest' ? 0 : Math.max(1, Math.round(n / 3));
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `Danas je ${today}. Napiši ${n} pitanja za temu „${topic}” (${TOPIC_SCOPE[topic] ?? topic}).

Mješavina:
- ${news} pitanja kao povod uzima svježu vijest iz zadnjih tjedana (pretraži portale ispod), pa ide sloj dublje – nikad čista vijest.
- ${n - news} pitanja iz tvog znanja o nogometu (najčešće razdoblje 1994.–2015.): poznati trenuci, kultni igrači, transferi, rekordi, priče.
Za pitanja iz znanja piši samo ono u što si siguran; svaku činjenicu u koju nisi 100 % siguran provjeri pretragom (Wikipedia, UEFA, ozbiljni portali). Uz svako pitanje stavi URL izvora koji potvrđuje činjenice.
Raznoliki formati (većina Otvoreno, ponešto ABC s mamcem, Tragovi, Karijera, Transfer put, Damoklov mač).

Gdje tražiti vijesti:
${SOURCES}

Primjeri pitanja koja ekipi odgovaraju (stil i težina):
${examples}

Već u bazi – ne ponavljaj ove odgovore: ${avoid.join(', ')}

${recipe}

Na kraju vrati SAMO JSON niz između <pitanja> i </pitanja>. Svaki element:
{"prompt": "...", "answer": "...", "accepted": ["varijante: prezime, bez kvačica…"], "explanation": "kratki kontekst", "format": "${FORMATS.filter((f) => f !== 'Slika' && f !== 'Postava').join('|')}", "options": ["A) …","B) …","C) …","D) …"] (samo ABC, inače []), "correct_option": 0 (indeks; -1 ako nije ABC), "list_items": [{"answer": "...", "accepted": []}] (samo Damoklov mač/Nabrajanje), "revealed_item": "" , "topics": ["${topic}"], "trick": "kratko: kut pitanja", "difficulty": 1-5, "source_url": "https://...", "kind": "vijest|znanje"}`,
    },
  ];

  let text = '';
  let stop = '';
  for (let turn = 0; turn < 4; turn++) {
    log.check();
    const stream = ai().messages.stream(
      {
        model: MODELS.extract,
        max_tokens: 32000,
        messages,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'low' },
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }],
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
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content });
  }

  const raw = text.match(/<pitanja>([\s\S]*?)<\/pitanja>/)?.[1] ?? text.match(/\[\s*\{[\s\S]*\}\s*\]/)?.[0];
  if (!raw) {
    log.add(`   Nije vratio pitanja (stop_reason: ${stop}).`);
    return [];
  }
  try {
    const list = (JSON.parse(raw) as Partial<Generated>[]).map((q) => clean(q, topic)).filter((q): q is Generated => !!q);
    const fromNews = list.filter((q) => q.kind === 'vijest').length;
    log.add(`   Napisano ${list.length} (${fromNews} iz vijesti, ${list.length - fromNews} iz znanja).`);
    return list;
  } catch {
    log.add('   Odgovor nije ispravan JSON.');
    return [];
  }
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
export async function startRun(trigger: 'cron' | 'manual', onlyTopic?: string): Promise<number | null> {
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
  const plan: PlanItem[] = onlyTopic && (TOPICS as readonly string[]).includes(onlyTopic) ? [{ topic: onlyTopic, n: SINGLE_TOPIC }] : await weeklyPlan();
  const { data } = await admin.from('generation_runs').insert({ trigger, stage: 'learn', log: '', state: { plan, index: 0, generated: [] } }).select('id').single();
  return data?.id ?? null;
}

type Stage = 'learn' | 'topic' | 'finish';
type State = { plan?: PlanItem[]; index?: number; generated?: Generated[] };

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
    const { data: existing } = await admin.from('questions').select('answer').in('status', ['active', 'draft', 'flagged']);
    const answers = (existing ?? []).map((q) => q.answer as string);
    const already = (state.generated ?? []).map((q) => q.answer);
    const avoid = [...answers, ...already].filter((a) => a.length < 40).slice(-350);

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
        log.add(`[${i + 1}/${plan.length}] ${item.topic} – pišem ${item.n} pitanja…`);
        await log.flush();
        let got: Generated[] = [];
        try {
          got = await writeTopic(item.topic, item.n, avoid, await fullRecipe(), await styleExamples(item.topic), log);
        } catch (e) {
          if (e instanceof Cancelled || log.abort.signal.aborted) throw e;
          // jedna tema koja zapne ne ruši cijeli krug
          log.add(`   Tema preskočena: ${e instanceof Error ? (e.name === 'TimeoutError' ? 'trajalo predugo' : e.message) : 'greška'}.`);
        }
        log.check();
        const generated = [...(state.generated ?? []), ...got];
        return i + 1 < plan.length ? next('topic', { index: i + 1, generated }) : next('finish', { index: i + 1, generated });
      }
      case 'finish': {
        const seen = new Set(answers.map(normalize));
        const fresh = (state.generated ?? []).filter((q) => {
          const n = normalize(q.answer);
          if (!n || seen.has(n)) return false;
          seen.add(n);
          return true;
        });
        log.add(`Ukupno novih (bez duplikata): ${fresh.length}.`);
        if (!fresh.length) return finish('done');

        log.add('AI provjera kvalitete…');
        await log.flush();
        const ratings: Awaited<ReturnType<typeof rateQuestions>> = [];
        for (let k = 0; k < fresh.length; k += 20) ratings.push(...(await rateQuestions(fresh.slice(k, k + 20))));
        log.check();
        const now = new Date().toISOString();
        const rows = fresh.map((q, i) => {
          const ok = ratings[i]?.verdict === 'ok';
          let host = 'Izvor';
          try {
            host = new URL(q.source_url).hostname.replace(/^www\./, '');
          } catch {}
          log.add(`${ok ? '✓ u trening' : `→ nacrt (${ratings[i]?.verdict ?? 'neocijenjeno'})`}: ${q.answer} – ${q.prompt.replace(/\s+/g, ' ').slice(0, 80)}…`);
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
            source_label: host.includes('wikipedia') ? 'Wikipedia' : host,
            verified: false,
            status: ok ? 'active' : 'draft',
            published_at: ok ? now : null,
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
        const active = rows.filter((r) => r.status === 'active').length;
        log.add(`Gotovo: ${active} u trening, ${rows.length - active} u nacrte.`);
        return finish('done', active, rows.length - active);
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
