import 'server-only';
import { domainOf, pickRamp, questionPrior, rate, targetSkill, verdictY } from './skill';
import { normalize } from './answers';
import { notify } from './push';
import { eloDeltas, RATED_PER_PAIR_PER_DAY } from './rating';
import { askJson, hasAi, MODELS } from './ai';
import type { AnswerResult, OpenResult } from './daily-quiz';
import { QUESTION_FIELDS, type Question } from './data';
import { gradeAnswer, GRACE_MS, hideAnswers, timeLimitMs } from './grade';
import { localDay } from './league';
import { createAdminClient } from './supabase/admin';
import { awardXp } from './xp-server';

export const PENALTIES = 5;
export const SUDDEN = 5;
export const SIXTY_MS = 60000;
/** Koliko igara s AI provjerom (60 sekundi) igrač smije započeti dnevno. */
export const AI_GAMES_PER_DAY = 10;
/** Koliko dugo vrijedi poziv uživo (skočni prozor, obavijest, prelazak u običan izazov). */
export const LIVE_INVITE_MS = 120000;

export type Kind = 'penali' | 'sezdeset' | 'prezivljavanje' | 'karijera' | 'toplista' | 'visanize' | 'redoslijed' | 'uljez' | 'veze' | 'bingo' | 'lanac';
/** Igre koje se igraju kroz "solo" motor (svaki igrač ima svoj run s istim sadržajem). */
export const RUN_KINDS = ['prezivljavanje', 'karijera', 'toplista', 'visanize', 'redoslijed', 'uljez', 'veze', 'bingo', 'lanac'] as const;
export const isRunKind = (k: string): k is (typeof RUN_KINDS)[number] => (RUN_KINDS as readonly string[]).includes(k);
export const KIND_LABEL: Record<Kind, string> = {
  penali: 'Penali', sezdeset: '60 sekundi', prezivljavanje: 'Preživljavanje', karijera: 'Pogodi karijeru', toplista: 'Imenuj postavu',
  visanize: 'Viša ili niža', redoslijed: 'Redoslijed', uljez: 'Uljez', veze: 'Veze', bingo: 'Bingo', lanac: 'Lanac',
};
export { playHref } from './games';
export type Duel = {
  id: number;
  kind: Kind;
  code: string;
  challenger: string;
  opponent: string | null;
  status: 'open' | 'sudden' | 'done' | 'declined';
  question_ids: number[] | null;
  sudden_ids: number[] | null;
  task_id: number | null;
  winner: string | null;
  created_at: string;
  finished_at: string | null;
  live?: boolean;
  live_start_at?: string | null;
  rated?: boolean;
  solo?: boolean;
  delta_challenger?: number | null;
  delta_opponent?: number | null;
};
type V = 'correct' | 'partial' | 'wrong';
export type DuelPlay = {
  duel_id: number;
  user_id: string;
  phase: 'main' | 'sudden';
  current_index: number;
  q_started_at: string | null;
  answers: { verdict: V; points: number; ms: number; text?: string; reason?: string }[];
  sudden: { verdict: V; points: number; ms: number }[];
  score: number;
  started_at: string;
  finished_at: string | null;
};

const db = () => createAdminClient();

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Kratka pitanja za penale (ABC, otvorena, slike, tragovi) oko razine oba igrača, od lakšeg prema težem. */
async function penaltyQuestions(level: number) {
  const { data } = await db()
    .from('questions')
    .select('id,rating,difficulty')
    .eq('status', 'active')
    .in('format', ['ABC', 'Otvoreno', 'Slika', 'Tragovi'])
    .or('quality.is.null,quality->>verdict.neq.sumnjivo')
    .limit(3000);
  const pool = (data ?? []).map((r) => ({ id: r.id as number, rating: (r.rating as number | null) ?? questionPrior(r.difficulty as number) }));
  const main = pickRamp(pool, level, PENALTIES, { below: 150, above: 150 });
  const rest = pool.filter((q) => !main.includes(q));
  const sudden = pickRamp(rest, level + 100, SUDDEN, { below: 50, above: 150 });
  return { main: main.map((q) => q.id), sudden: sudden.map((q) => q.id) };
}

export async function aiGamesToday(userId: string) {
  const since = new Date(localDay() + 'T00:00:00+01:00').toISOString();
  const { count } = await db().from('duel_plays').select('duel_id, duels!inner(kind)', { count: 'exact', head: true }).eq('user_id', userId).eq('duels.kind', 'sezdeset').gte('started_at', since);
  return count ?? 0;
}

export async function createDuel(userId: string, kind: Kind, opponent: string | null, opts: { taskId?: number; solo?: boolean } = {}): Promise<{ error?: string; duel?: Duel }> {
  if (opponent === userId) return { error: 'Ne možeš izazvati sam sebe.' };
  const row: Record<string, unknown> = { kind, challenger: userId, opponent: opts.solo ? null : opponent, solo: !!opts.solo };
  if (isRunKind(kind)) {
    if (kind === 'lanac') {
      const { chainGamesToday, CHAIN_PER_DAY } = await import('./minigames');
      if ((await chainGamesToday(userId)) >= CHAIN_PER_DAY) return { error: `Danas si već odigrao ${CHAIN_PER_DAY} Lanaca (AI provjere). Nove sutra – ostale igre su neograničene.` };
    }
    const { pickContent } = await import('./solo');
    const ids = await pickContent(kind, true, await targetSkill(domainOf(kind), userId, opts.solo ? null : opponent), userId);
    if (!ids.length) return { error: 'Nema dovoljno sadržaja za ovu igru.' };
    row.question_ids = ids;
  } else if (kind === 'penali') {
    const { main, sudden } = await penaltyQuestions(await targetSkill('quiz', userId, opponent));
    if (main.length < PENALTIES) return { error: 'Nema dovoljno pitanja.' };
    row.question_ids = main;
    row.sudden_ids = sudden;
  } else {
    if ((await aiGamesToday(userId)) >= AI_GAMES_PER_DAY) return { error: `Danas si odigrao ${AI_GAMES_PER_DAY} igara „60 sekundi”. Nove sutra – ostale igre su neograničene.` };
    if (opts.taskId) {
      const { data: t } = await db().from('game_tasks').select('id').eq('id', opts.taskId).eq('status', 'active').maybeSingle();
      if (!t) return { error: 'Ta tema više ne postoji.' };
      row.task_id = t.id;
      const { data, error } = await db().from('duels').insert(row).select('*').single<Duel>();
      if (error || !data) return { error: 'Izazov se nije mogao napraviti.' };
      return { duel: data };
    }
    const { data: tasks } = await db().from('game_tasks').select('id').eq('status', 'active').neq('source', 'custom');
    // izbjegni zadatke koje je igrač nedavno imao
    const { data: recent } = await db().from('duels').select('task_id').eq('kind', 'sezdeset').or(`challenger.eq.${userId},opponent.eq.${userId}`).order('created_at', { ascending: false }).limit(40);
    const seen = new Set((recent ?? []).map((r) => r.task_id));
    const pool = (tasks ?? []).filter((t) => !seen.has(t.id));
    const pick = shuffle(pool.length ? pool : tasks ?? [])[0];
    if (!pick) return { error: 'Još nema zadataka za ovu igru.' };
    row.task_id = pick.id;
  }
  const { data, error } = await db().from('duels').insert(row).select('*').single<Duel>();
  if (error || !data) return { error: 'Izazov se nije mogao napraviti.' };
  return { duel: data };
}

export async function getDuel(id: number) {
  const { data } = await db().from('duels').select('*').eq('id', id).maybeSingle<Duel>();
  return data;
}

export async function duelByCode(code: string) {
  if (!/^[a-f0-9]{6,20}$/.test(code)) return null;
  const { data } = await db().from('duels').select('*').eq('code', code).maybeSingle<Duel>();
  return data;
}

/** Netko je otvorio link izazova: postaje protivnik (ako je mjesto slobodno). */
export async function acceptDuel(userId: string, duel: Duel): Promise<{ error?: string }> {
  if (duel.challenger === userId || duel.opponent === userId) return {};
  if (duel.opponent) return { error: 'Ovaj izazov je već prihvatio netko drugi.' };
  if (duel.kind === 'sezdeset' && (await aiGamesToday(userId)) >= AI_GAMES_PER_DAY) return { error: 'Danas si odigrao maksimalan broj igara „60 sekundi”. Probaj sutra.' };
  const { data } = await db().from('duels').update({ opponent: userId }).eq('id', duel.id).is('opponent', null).select('id');
  return data?.length ? {} : { error: 'Ovaj izazov je već prihvatio netko drugi.' };
}

export async function duelPlays(duelId: number) {
  const { data } = await db().from('duel_plays').select('*').eq('duel_id', duelId);
  return (data ?? []) as DuelPlay[];
}

/** Rezultati obaju igrača u istom obliku za sve igre (run-igre čitaju solo_runs). */
export async function anyPlays(d: Pick<Duel, 'id' | 'kind'>): Promise<DuelPlay[]> {
  if (!isRunKind(d.kind)) return duelPlays(d.id);
  const { data } = await db().from('solo_runs').select('user_id,score,finished_at,q_started_at,answers,state,current_index').eq('duel_id', d.id);
  return (data ?? []).map((r) => ({ ...r, duel_id: d.id, answers: [], sudden: [], run: r })) as unknown as DuelPlay[];
}

async function myDuelPlay(duelId: number, userId: string) {
  const { data } = await db().from('duel_plays').select('*').eq('duel_id', duelId).eq('user_id', userId).maybeSingle<DuelPlay>();
  return data;
}

async function ensurePlay(duelId: number, userId: string) {
  let p = await myDuelPlay(duelId, userId);
  if (!p) {
    await db().from('duel_plays').upsert({ duel_id: duelId, user_id: userId }, { onConflict: 'duel_id,user_id', ignoreDuplicates: true });
    p = await myDuelPlay(duelId, userId);
  }
  return p;
}

const isPlayer = (d: Duel, u: string) => d.challenger === u || d.opponent === u;

async function questionById(id: number) {
  const { data } = await db().from('questions').select(QUESTION_FIELDS).eq('id', id).single<Question>();
  return data;
}

// ───────────────────────── Penali ─────────────────────────

/** Koja pitanja igrač trenutno puca: glavnih 5 ili raspucavanje. */
function stage(d: Duel, p: DuelPlay) {
  if (!p.finished_at) return { phase: 'main' as const, ids: d.question_ids ?? [], done: p.answers.length };
  if (d.status === 'sudden' && p.sudden.length < SUDDEN) return { phase: 'sudden' as const, ids: d.sudden_ids ?? [], done: p.sudden.length };
  return null;
}

export async function openDuelQuestion(userId: string, duelId: number, _index: number): Promise<OpenResult> {
  const [d, existing] = await Promise.all([getDuel(duelId), myDuelPlay(duelId, userId)]);
  if (!d || d.kind !== 'penali' || !isPlayer(d, userId) || d.status === 'done' || d.status === 'declined') return { done: true };
  const p = existing ?? (await ensurePlay(duelId, userId));
  if (!p) return { done: true };
  const st = stage(d, p);
  if (!st || st.done >= st.ids.length) return { done: true };
  let started = p.q_started_at;
  const startWrite = started ? null : (started = new Date().toISOString());
  const [raw] = await Promise.all([
    questionById(st.ids[st.done]),
    startWrite ? db().from('duel_plays').update({ q_started_at: startWrite }).eq('duel_id', duelId).eq('user_id', userId) : null,
  ]);
  if (!raw) return { done: true };
  const q = raw;
  const limitMs = timeLimitMs(q.format);
  const list = st.phase === 'main' ? p.answers : p.sudden;
  return { index: st.done, total: st.ids.length, question: hideAnswers(q), limitMs, remainingMs: Math.max(0, limitMs - (Date.now() - new Date(started).getTime())), score: p.score, answers: list };
}

export async function answerDuelQuestion(userId: string, duelId: number, index: number, typed: string, slots?: string[]): Promise<AnswerResult | null> {
  const [d, p] = await Promise.all([getDuel(duelId), myDuelPlay(duelId, userId)]);
  if (!d || d.kind !== 'penali' || !isPlayer(d, userId)) return null;
  if (!p || !p.q_started_at) return null;
  const st = stage(d, p);
  if (!st || st.done !== index) return null;
  const raw = await questionById(st.ids[index]);
  if (!raw) return null;
  const q = raw;
  const limitMs = timeLimitMs(q.format);
  const elapsed = Date.now() - new Date(p.q_started_at).getTime();
  const timedOut = elapsed > limitMs + GRACE_MS;
  const g = timedOut ? { verdict: 'wrong' as const, byAi: false } : await gradeAnswer(q, typed.slice(0, 600), slots, userId);
  // penal je gol samo kad je odgovor točan
  const goal = g.verdict === 'correct' ? 1 : 0;
  const entry = { verdict: g.verdict, points: goal, ms: Math.min(elapsed, limitMs) };
  const finishedStage = index + 1 >= st.ids.length;
  const patch: Record<string, unknown> = { q_started_at: null };
  if (st.phase === 'main') {
    patch.answers = [...p.answers, entry];
    patch.score = p.score + goal;
    patch.current_index = index + 1;
    if (finishedStage) patch.finished_at = new Date().toISOString();
  } else {
    patch.sudden = [...p.sudden, entry];
    patch.phase = 'sudden';
  }
  // isti sat (q_started_at) = isto pitanje; drugi klik ili drugi tab ne broji se dvaput
  const { data: upd } = await db().from('duel_plays').update(patch).eq('duel_id', duelId).eq('user_id', userId).eq('q_started_at', p.q_started_at).select('duel_id');
  if (!upd?.length) return null;
  await rate(userId, 'quiz', 'q', q.id, verdictY(g.verdict));
  let finished = finishedStage;
  if (finishedStage || st.phase === 'sudden') {
    await resolveDuel(duelId);
    // raspucavanje je možda odlučeno prije 5. penala
    if (!finished) finished = (await getDuel(duelId))?.status === 'done';
  }
  return { verdict: g.verdict, points: goal, score: (patch.score as number) ?? p.score, reason: 'reason' in g ? g.reason : undefined, byAi: g.byAi, listHits: 'listHits' in g ? g.listHits : undefined, question: q, finished, timedOut };
}

/** Promjena rejtinga nakon završenog dvoboja (jednom po dvoboju; protiv istog protivnika najviše 2 dnevno). */
export async function applyRating(d: Pick<Duel, 'id' | 'challenger' | 'opponent'>, winner: string | null) {
  if (!d.opponent) return;
  const admin = db();
  const since = new Date(Date.now() - 86400000).toISOString();
  const { count } = await admin.from('duels').select('id', { count: 'exact', head: true }).eq('rated', true).gte('finished_at', since)
    .or(`and(challenger.eq.${d.challenger},opponent.eq.${d.opponent}),and(challenger.eq.${d.opponent},opponent.eq.${d.challenger})`);
  if ((count ?? 0) >= RATED_PER_PAIR_PER_DAY) return;
  // zaključaj: samo jedan poziv smije primijeniti rejting
  const { data: lock } = await admin.from('duels').update({ rated: true }).eq('id', d.id).eq('rated', false).select('id');
  if (!lock?.length) return;
  const { data: ps } = await admin.from('profiles').select('id,duel_rating,duel_games').in('id', [d.challenger, d.opponent]);
  const a = ps?.find((p) => p.id === d.challenger);
  const b = ps?.find((p) => p.id === d.opponent);
  if (!a || !b) return;
  const result = winner === null ? 0.5 : winner === a.id ? 1 : 0;
  const { da, db: dbb } = eloDeltas(a.duel_rating, b.duel_rating, a.duel_games, b.duel_games, result);
  await Promise.all([
    admin.from('profiles').update({ duel_rating: a.duel_rating + da, duel_games: a.duel_games + 1 }).eq('id', a.id),
    admin.from('profiles').update({ duel_rating: b.duel_rating + dbb, duel_games: b.duel_games + 1 }).eq('id', b.id),
    admin.from('duels').update({ delta_challenger: da, delta_opponent: dbb }).eq('id', d.id),
  ]);
}

/** Kad oba igrača završe: pobjednik, ili raspucavanje kod penala. */
type Side = { user_id: string; score: number; finished_at: string | null };

/** Zatvori dvoboj: pobjednik, rejting, obavijest onome tko je prvi odigrao, XP. */
async function completeDuel(d: Duel, winner: string | null, a: Side, b: Side) {
  const { data: upd } = await db().from('duels').update({ status: 'done', winner, finished_at: new Date().toISOString() }).eq('id', d.id).neq('status', 'done').select('id');
  if (!upd?.length) return;
  await applyRating(d, winner);
  // tko je prvi odigrao, čeka rezultat → obavijest (kod igre uživo oboje su tu pa ne treba)
  if (!d.live) {
    const first = new Date(a.finished_at!).getTime() <= new Date(b.finished_at!).getTime() ? a : b;
    const second = first === a ? b : a;
    const { data: who } = await db().from('profiles').select('display_name').eq('id', second.user_id).maybeSingle();
    const res = !winner ? 'Neriješeno' : winner === first.user_id ? 'Pobijedio si' : 'Izgubio si';
    await notify(first.user_id, 'result', String(d.id), {
      title: `🏁 ${who?.display_name ?? 'Protivnik'} je odigrao`,
      body: `${res} ${first.score}:${second.score} – ${KIND_LABEL[d.kind as Kind] ?? 'Dvoboj'}`,
      url: `/igre/${d.id}`,
    });
  }
  await Promise.all([
    awardXp(a.user_id, 'duel_play', 10, String(d.id)),
    awardXp(b.user_id, 'duel_play', 10, String(d.id)),
    winner ? awardXp(winner, 'duel_win', 30, String(d.id)) : null,
  ]);
}

/** Dvoboj u "run" igrama: kad oba igrača završe, više bodova pobjeđuje (Veze: kod jednakih bodova brže). */
export async function resolveRunDuel(duelId: number) {
  const d = await getDuel(duelId);
  if (!d || !d.opponent || d.status === 'done') return;
  const { data: runs } = await db().from('solo_runs').select('user_id,score,finished_at,state').eq('duel_id', duelId);
  const a = runs?.find((r) => r.user_id === d.challenger);
  const b = runs?.find((r) => r.user_id === d.opponent);
  if (!a?.finished_at || !b?.finished_at) return;
  let winner: string | null = a.score === b.score ? null : a.score > b.score ? a.user_id : b.user_id;
  if (!winner && d.kind === 'veze') {
    const ma = (a.state as { ms?: number })?.ms ?? Infinity;
    const mb = (b.state as { ms?: number })?.ms ?? Infinity;
    if (ma !== mb) winner = ma < mb ? a.user_id : b.user_id;
  }
  await completeDuel(d, winner, a as Side, b as Side);
}

export async function resolveDuel(duelId: number) {
  const d = await getDuel(duelId);
  if (!d || !d.opponent || d.status === 'done') return;
  const plays = await duelPlays(duelId);
  const a = plays.find((x) => x.user_id === d.challenger);
  const b = plays.find((x) => x.user_id === d.opponent);
  if (!a?.finished_at || !b?.finished_at) return;
  const done = (winner: string | null) => completeDuel(d, winner, a, b);
  if (a.score !== b.score) return done(a.score > b.score ? a.user_id : b.user_id);
  if (d.kind === 'sezdeset') return done(null);
  if (d.status === 'open') {
    await db().from('duels').update({ status: 'sudden' }).eq('id', duelId).eq('status', 'open');
    return;
  }
  // raspucavanje: pucaju se parovi redom; čim u istom paru jedan zabije a drugi promaši – gotovo (kao na terenu)
  const pairs = Math.min(a.sudden.length, b.sudden.length);
  for (let k = 0; k < pairs; k++) {
    const ga = a.sudden[k]?.verdict === 'correct';
    const gb = b.sudden[k]?.verdict === 'correct';
    if (ga !== gb) return done(ga ? a.user_id : b.user_id);
  }
  if (a.sudden.length < SUDDEN || b.sudden.length < SUDDEN) return;
  return done(null);
}

// ───────────────────────── 60 sekundi ─────────────────────────

export type Task = { id: number; prompt: string; example: string | null };

export async function startSixty(userId: string, duelId: number): Promise<{ error?: string; task?: Task; remainingMs?: number; done?: boolean }> {
  const d = await getDuel(duelId);
  if (!d || d.kind !== 'sezdeset' || !isPlayer(d, userId)) return { error: 'Igra ne postoji.' };
  const p = await ensurePlay(duelId, userId);
  if (!p) return { error: 'Igra se nije mogla pokrenuti.' };
  if (p.finished_at) return { done: true };
  let started = p.q_started_at;
  if (!started) {
    started = new Date().toISOString();
    await db().from('duel_plays').update({ q_started_at: started }).eq('duel_id', duelId).eq('user_id', userId);
  }
  const { data: task } = await db().from('game_tasks').select('id,prompt,example').eq('id', d.task_id!).single<Task>();
  return { task: task!, remainingMs: Math.max(0, SIXTY_MS - (Date.now() - new Date(started).getTime())) };
}

const TASK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['n', 'verdict', 'canonical', 'reason'],
        properties: {
          n: { type: 'integer' },
          verdict: { type: 'string', enum: ['correct', 'wrong'] },
          canonical: { type: 'string', description: 'puno ime/naziv onoga na što je igrač mislio (prazno ako se ne zna)' },
          reason: { type: 'string', description: 'kratko na hrvatskom, do 10 riječi' },
        },
      },
    },
  },
};

/** Ocijeni odgovore jednim pozivom. Odgovori koje je AI već ocijenio za taj zadatak se ne šalju ponovno. */
export async function gradeTask(task: Task, items: string[]) {
  const admin = db();
  const clean = [...new Map(items.map((t) => t.trim().slice(0, 80)).filter(Boolean).map((t) => [normalize(t), t])).entries()].filter(([n]) => n);
  const { data: known } = await admin.from('task_answers').select('norm,display,verdict,reason').eq('task_id', task.id).in('norm', clean.map(([n]) => n));
  const cache = new Map((known ?? []).map((k) => [k.norm, k]));
  const unknown = clean.filter(([n]) => !cache.has(n));
  if (unknown.length && hasAi()) {
    try {
      const r = await askJson<{ items: { n: number; verdict: 'correct' | 'wrong'; canonical: string; reason: string }[] }>({
        model: MODELS.extract,
        system: `Ti si strogi sudac nogometnog kviza. Zadatak: igrač je imao 60 sekundi da nabroji što više pojmova koji ispunjavaju uvjet. Za svaki upisani pojam odluči je li točan.
- Ako je zadatak zatvoren popis (prvaci, finalisti, dobitnici nagrade, domaćini…), najprije se u sebi prisjeti CIJELOG popisa kroz cijelu povijest natjecanja (i rane, manje poznate prvake) i svaki pojam provjeri prema tom popisu. Ne odbijaj pojam samo zato što nije među najpoznatijima.
- Točno samo ako pojam ispunjava SVE uvjete zadatka. Ako je dvosmisleno ili stvarno nisi siguran → wrong.
- Tipfeleri, nadimci i uobičajeni kratki nazivi su u redu (npr. "Juve", "Barca", "Ibra").
- Isti pojam upisan dvaput (drugačije napisan) broji se samo jednom: drugi put → wrong s razlogom "ponovljeno".`,
        schema: TASK_SCHEMA,
        maxTokens: 3000,
        content: `Zadatak: ${task.prompt}\n\nUpisano:\n${unknown.map(([, t], i) => `${i + 1}. ${t}`).join('\n')}`,
      });
      const rows = r.items.flatMap((it) => {
        const u = unknown[it.n - 1];
        if (!u) return [];
        return [{ task_id: task.id, norm: u[0], display: it.canonical?.trim() || u[1], verdict: it.verdict, reason: it.reason }];
      });
      for (const row of rows) cache.set(row.norm, row);
      // "ponovljeno" ovisi o ovoj igri, pa se ne pamti
      const toStore = rows.filter((x) => !/ponovljen/i.test(x.reason));
      if (toStore.length) await admin.from('task_answers').upsert(toStore, { onConflict: 'task_id,norm', ignoreDuplicates: true });
    } catch (e) {
      console.error('AI provjera 60 sekundi nije uspjela', e);
    }
  }
  // isti kanonski pojam se broji jednom
  const counted = new Set<string>();
  return clean.map(([n, text]) => {
    const k = cache.get(n);
    if (!k) return { text, verdict: 'wrong' as const, reason: 'nije provjereno' };
    const canon = normalize(k.display);
    if (k.verdict === 'correct' && counted.has(canon)) return { text, verdict: 'wrong' as const, reason: 'ponovljeno' };
    if (k.verdict === 'correct') counted.add(canon);
    return { text, verdict: k.verdict as 'correct' | 'wrong', reason: k.reason ?? '', canonical: k.display };
  });
}

/** Točno +1, netočno −1 (da se ne isplati nabrajati nasumce). Ponovljeno i neprovjereno se ne kažnjava. Ukupno ne ide ispod 0. */
export function sixtyPoints(g: { verdict: string; reason?: string }) {
  if (g.verdict === 'correct') return 1;
  if (/ponovljen|nije provjereno/i.test(g.reason ?? '')) return 0;
  return -1;
}
export function sixtyScore(graded: { verdict: string; reason?: string }[]) {
  return Math.max(0, graded.reduce((s, g) => s + sixtyPoints(g), 0));
}

export async function submitSixty(userId: string, duelId: number, items: string[]) {
  const d = await getDuel(duelId);
  if (!d || d.kind !== 'sezdeset' || !isPlayer(d, userId)) return { error: 'Igra ne postoji.' };
  const p = await myDuelPlay(duelId, userId);
  if (!p || p.finished_at || !p.q_started_at) return { error: 'Igra je već završena.' };
  const elapsed = Date.now() - new Date(p.q_started_at).getTime();
  // što stigne nakon isteka (uz malu toleranciju za mrežu) se ne računa
  if (elapsed > SIXTY_MS + GRACE_MS + 3000) items = [];
  const { data: task } = await db().from('game_tasks').select('id,prompt,example').eq('id', d.task_id!).single<Task>();
  const graded = await gradeTask(task!, items.slice(0, 40));
  const score = sixtyScore(graded);
  const { data: upd } = await db()
    .from('duel_plays')
    .update({ answers: graded.map((g) => ({ verdict: g.verdict, points: sixtyPoints(g),  ms: 0, text: g.text, reason: g.reason })), score, finished_at: new Date().toISOString(), q_started_at: null })
    .eq('duel_id', duelId)
    .eq('user_id', userId)
    .is('finished_at', null)
    .select('duel_id');
  if (!upd?.length) return { error: 'Igra je već završena.' };
  if (d.solo) await db().from('duels').update({ status: 'done', finished_at: new Date().toISOString() }).eq('id', duelId);
  else await resolveDuel(duelId);
  return { graded, score };
}

// ───────────────────────── Pregled za karticu Igre ─────────────────────────

export const EXPIRE_MS = 7 * 86400000;

export async function myDuels(userId: string) {
  const { data } = await db().from('duels').select('*').or(`challenger.eq.${userId},opponent.eq.${userId}`).eq('solo', false).order('created_at', { ascending: false }).limit(60);
  const duels = (data ?? []) as Duel[];
  // poziv uživo na koji nitko nije došao u 2 minute postaje običan izazov
  const stale = duels.filter((d) => d.live && !d.live_start_at && Date.now() - new Date(d.created_at).getTime() > LIVE_INVITE_MS);
  if (stale.length) {
    await db().from('duels').update({ live: false }).in('id', stale.map((d) => d.id));
    for (const d of stale) d.live = false;
  }
  const ids = duels.map((d) => d.id);
  const runIds = duels.filter((d) => isRunKind(d.kind)).map((d) => d.id);
  const [{ data: dp }, { data: runs }] = await Promise.all([
    ids.length ? db().from('duel_plays').select('duel_id,user_id,score,finished_at,sudden').in('duel_id', ids) : Promise.resolve({ data: [] as { duel_id: number; user_id: string; score: number; finished_at: string | null; sudden: unknown[] }[] }),
    runIds.length ? db().from('solo_runs').select('duel_id,user_id,score,finished_at').in('duel_id', runIds) : Promise.resolve({ data: [] as { duel_id: number; user_id: string; score: number; finished_at: string | null }[] }),
  ]);
  // run-igre (Preživljavanje, Veze…) imaju rezultate u solo_runs – spoji u isti oblik
  const plays = [...(dp ?? []), ...(runs ?? []).map((r) => ({ ...r, sudden: [] as unknown[] }))];
  // izazov koji 7 dana nitko nije prihvatio/odigrao istječe
  const expired = duels.filter((d) => d.status === 'open' && Date.now() - new Date(d.created_at).getTime() > EXPIRE_MS && !(d.opponent && (plays ?? []).some((p) => p.duel_id === d.id && p.user_id === d.opponent)));
  if (expired.length) {
    await db().from('duels').update({ status: 'declined' }).in('id', expired.map((d) => d.id)).eq('status', 'open');
    for (const d of expired) d.status = 'declined';
  }
  // započet dvoboj koji netko nije dovršio 7 dana: zatvori ga s rezultatom kakav jest (nedovršeno = promašeno)
  const abandoned = duels.filter((d) => (d.status === 'open' || d.status === 'sudden') && Date.now() - new Date(d.created_at).getTime() > EXPIRE_MS && !expired.includes(d));
  for (const d of abandoned) {
    if (isRunKind(d.kind)) {
      await db().from('solo_runs').update({ finished_at: new Date().toISOString(), q_started_at: null }).eq('duel_id', d.id).is('finished_at', null);
      if (d.opponent && (plays ?? []).some((p) => p.duel_id === d.id && p.user_id === d.opponent)) await resolveRunDuel(d.id);
      else await db().from('duels').update({ status: 'declined' }).eq('id', d.id).eq('status', 'open');
      continue;
    }
    const ps = (plays ?? []).filter((p) => p.duel_id === d.id);
    const a = ps.find((p) => p.user_id === d.challenger);
    const b = ps.find((p) => p.user_id === d.opponent);
    const sa = (a?.score ?? 0) + (d.status === 'sudden' ? ((a?.sudden ?? []) as { points: number }[]).filter((x) => x.points > 0).length : 0);
    const sb = (b?.score ?? 0) + (d.status === 'sudden' ? ((b?.sudden ?? []) as { points: number }[]).filter((x) => x.points > 0).length : 0);
    const winner = sa === sb ? null : sa > sb ? d.challenger : d.opponent;
    const now = new Date().toISOString();
    await db().from('duel_plays').update({ finished_at: now, q_started_at: null }).eq('duel_id', d.id).is('finished_at', null);
    const { data: closed } = await db().from('duels').update({ status: 'done', winner, finished_at: now }).eq('id', d.id).in('status', ['open', 'sudden']).select('id');
    if (closed?.length) await applyRating(d, winner);
    d.status = 'done';
    d.winner = winner;
    for (const p of ps) if (!p.finished_at) p.finished_at = now;
  }
  return duels.map((d) => {
    const ps = (plays ?? []).filter((p) => p.duel_id === d.id);
    const mine = ps.find((p) => p.user_id === userId);
    const other = d.challenger === userId ? d.opponent : d.challenger;
    const theirs = ps.find((p) => p.user_id === other);
    const myTurn =
      d.status !== 'done' && d.status !== 'declined' && (d.opponent !== null || d.challenger === userId) &&
      (!mine?.finished_at || (d.status === 'sudden' && (mine.sudden?.length ?? 0) < SUDDEN));
    return { ...d, other, myScore: mine?.score ?? null, theirScore: theirs?.score ?? null, myDone: !!mine?.finished_at, theirDone: !!theirs?.finished_at, myTurn, closable: canClose(d, userId, ps) };
  });
}

/** Izazov se može povući (izazivač) ili odbiti (izazvani) dok ga izazvani nije počeo igrati. */
export function canClose(d: Pick<Duel, 'status' | 'challenger' | 'opponent'>, userId: string, plays: { user_id: string }[]) {
  if (d.status !== 'open') return false;
  if (d.challenger !== userId && d.opponent !== userId) return false;
  return !d.opponent || !plays.some((p) => p.user_id === d.opponent);
}

export async function closeDuel(userId: string, duelId: number) {
  const d = await getDuel(duelId);
  if (!d) return false;
  const plays = isRunKind(d.kind) ? ((await db().from('solo_runs').select('user_id').eq('duel_id', duelId)).data ?? []) : await duelPlays(duelId);
  if (!canClose(d, userId, plays)) return false;
  await db().from('duels').update({ status: 'declined', live: false }).eq('id', duelId).eq('status', 'open');
  return true;
}
