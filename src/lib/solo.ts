import 'server-only';
import { BASE_SKILL, domainOf, pickRamp, questionPrior, rate, skillOf, verdictY } from './skill';
import { revalidatePath } from 'next/cache';
import { checkText } from './answers';
import type { AnswerResult, OpenResult } from './daily-quiz';
import { QUESTION_FIELDS, type Question } from './data';
import { gradeAnswer, GRACE_MS, hideAnswers, timeLimitMs } from './grade';
import { createAdminClient } from './supabase/admin';
import { awardXp } from './xp-server';

export type SoloGame = 'prezivljavanje' | 'karijera' | 'toplista' | 'visanize' | 'redoslijed' | 'uljez' | 'veze' | 'bingo' | 'lanac';
export const SOLO_GAMES: SoloGame[] = ['prezivljavanje', 'karijera', 'toplista', 'visanize', 'redoslijed', 'uljez', 'veze', 'bingo', 'lanac'];
export const isSoloGame = (g: string): g is SoloGame => (SOLO_GAMES as string[]).includes(g);
export const CAREERS_PER_RUN = 5;
export const LINEUP_MS = 120000;

type Run = {
  id: number;
  user_id: string;
  team_id: number | null;
  game: SoloGame;
  question_ids: number[];
  current_index: number;
  q_started_at: string | null;
  state: Record<string, unknown>;
  answers: { verdict: 'correct' | 'partial' | 'wrong'; points: number; ms: number }[];
  score: number;
  finished_at: string | null;
  duel_id: number | null;
  started_at?: string;
};
export type { Run };

const db = () => createAdminClient();

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

async function activeIds(formats: string[]) {
  const { data } = await db().from('questions').select('id,difficulty,rating').eq('status', 'active').in('format', formats).or('quality.is.null,quality->>verdict.neq.sumnjivo').limit(3000);
  return (data ?? []).map((q) => ({ id: q.id as number, rating: (q.rating as number | null) ?? questionPrior(q.difficulty as number) }));
}

/** Sadržaj jedne igre (isti se koristi i za dvoboj – oba igrača dobiju isto). */
/**
 * Sadržaj jedne igre (isti se koristi i za dvoboj – oba igrača dobiju isto).
 * level = razina igrača (ili prosjek dvojice u dvoboju); sadržaj se slaže oko nje, od malo lakšeg prema težem.
 */
export async function pickContent(game: SoloGame, forDuel = false, level = BASE_SKILL, userId?: string): Promise<number[]> {
  if (game === 'prezivljavanje') {
    // zagrijavanje malo ispod razine, pa brzo teže; poslije 15. pitanja sve iznad razine
    const qs = await activeIds(['ABC', 'Otvoreno', 'Slika', 'Tragovi']);
    const first = pickRamp(qs, level, 15, { below: 250, above: 150 });
    const rest = qs.filter((q) => !first.includes(q));
    const hard = pickRamp(rest, level + 250, 65, { below: 50, above: 250, spread: 10 }).sort((a, b) => a.rating - b.rating);
    return [...first, ...hard].map((q) => q.id);
  }
  if (game === 'karijera') return pickRamp(await activeIds(['Karijera']), level, CAREERS_PER_RUN, { below: 100, above: 150 }).map((q) => q.id);
  if (game === 'toplista') return pickRamp(await activeIds(['Postava']), level + 50, 1, { spread: 8 }).map((q) => q.id);
  const { pickMiniContent } = await import('./minigames');
  return pickMiniContent(game, forDuel, level, userId);
}

export async function startSolo(userId: string, teamId: number | null, game: SoloGame, duel?: { id: number; question_ids: number[] }) {
  if (duel) {
    const { data: existing } = await db().from('solo_runs').select('id').eq('duel_id', duel.id).eq('user_id', userId).maybeSingle();
    if (existing) return { id: existing.id as number };
  }
  const ids = duel ? duel.question_ids : await pickContent(game, false, await skillOf(userId, domainOf(game)), userId);
  if (!ids.length) return { error: 'Nema dovoljno pitanja za ovu igru.' };
  const { data, error } = await db().from('solo_runs').insert({ user_id: userId, team_id: teamId, game, question_ids: ids, duel_id: duel?.id ?? null }).select('id').single();
  if ((error || !data) && duel) {
    // dvostruki dodir: drugi zahtjev je već otvorio igru za ovaj dvoboj – samo nastavi u njoj
    // drugačiji upit od provjere na vrhu: isti GET bi React u renderu stranice vratio iz memorije (prazno)
    const { data: again } = await db().from('solo_runs').select('id,duel_id').eq('user_id', userId).eq('duel_id', duel.id).maybeSingle();
    if (again) return { id: again.id as number };
  }
  if (error || !data) return { error: 'Igra se nije mogla pokrenuti.' };
  return { id: data.id as number };
}

export async function getRun(id: number, userId: string) {
  const { data } = await db().from('solo_runs').select('*').eq('id', id).eq('user_id', userId).maybeSingle<Run>();
  return data;
}

async function question(id: number) {
  const { data } = await db().from('questions').select(QUESTION_FIELDS).eq('id', id).single<Question>();
  return data;
}

/** Kraj igre: XP za igru i za novi osobni rekord. Vraća je li rekord. */
export async function finishRun(run: Run, score: number) {
  revalidatePath('/igre'); // novi rekord se odmah vidi
  if (run.duel_id) {
    // dvoboj: rekordi i solo XP se ne računaju, nego pobjednik kad oboje završe
    const { resolveRunDuel } = await import('./duels');
    await resolveRunDuel(run.duel_id);
    return false;
  }
  const { data: best } = await db().from('solo_runs').select('score').eq('user_id', run.user_id).eq('game', run.game).is('duel_id', null).not('finished_at', 'is', null).neq('id', run.id).order('score', { ascending: false }).limit(1).maybeSingle();
  const record = score > 0 && score > (best?.score ?? 0);
  await awardXp(run.user_id, 'solo_play', 5, String(run.id), run.team_id);
  if (record) await awardXp(run.user_id, 'solo_record', 25, String(run.id), run.team_id);
  return record;
}

// ───────────────────────── Preživljavanje (do prvog promašaja) ─────────────────────────

export async function openSurvival(userId: string, runId: number): Promise<OpenResult> {
  const run = await getRun(runId, userId);
  if (!run || run.game !== 'prezivljavanje' || run.finished_at) return { done: true };
  const i = run.current_index;
  if (i >= run.question_ids.length) return { done: true };
  let started = run.q_started_at;
  if (!started) {
    started = new Date().toISOString();
    await db().from('solo_runs').update({ q_started_at: started }).eq('id', runId);
  }
  const q = await question(run.question_ids[i]);
  if (!q) return { done: true };
  const limitMs = Math.min(timeLimitMs(q.format), 25000);
  return { index: i, total: run.question_ids.length, question: hideAnswers(q), limitMs, remainingMs: Math.max(0, limitMs - (Date.now() - new Date(started).getTime())), score: run.score, answers: run.answers };
}

export async function answerSurvival(userId: string, runId: number, index: number, typed: string, slots?: string[]): Promise<(AnswerResult & { record?: boolean }) | null> {
  const run = await getRun(runId, userId);
  if (!run || run.finished_at || run.current_index !== index || !run.q_started_at) return null;
  const q = await question(run.question_ids[index]);
  if (!q) return null;
  const limitMs = Math.min(timeLimitMs(q.format), 25000);
  const elapsed = Date.now() - new Date(run.q_started_at).getTime();
  const timedOut = elapsed > limitMs + GRACE_MS;
  const g = timedOut ? { verdict: 'wrong' as const, byAi: false } : await gradeAnswer(q, typed.slice(0, 600), slots, userId);
  const ok = g.verdict === 'correct';
  const score = run.score + (ok ? 1 : 0);
  const finished = !ok || index + 1 >= run.question_ids.length;
  const { data: upd } = await db()
    .from('solo_runs')
    .update({ answers: [...run.answers, { verdict: g.verdict, points: ok ? 1 : 0, ms: Math.min(elapsed, limitMs) }], score, current_index: index + 1, q_started_at: null, finished_at: finished ? new Date().toISOString() : null })
    .eq('id', runId)
    .eq('current_index', index)
    .select('id');
  if (!upd?.length) return null;
  await rate(userId, 'quiz', 'q', q.id, verdictY(g.verdict));
  const record = finished ? await finishRun(run, score) : false;
  return { verdict: g.verdict, points: ok ? 1 : 0, score, reason: 'reason' in g ? g.reason : undefined, byAi: g.byAi, listHits: 'listHits' in g ? g.listHits : undefined, question: q, finished, timedOut, record };
}

// ───────────────────────── Pogodi karijeru (klubovi se otkrivaju jedan po jedan) ─────────────────────────

const CAREER_ROW = /^(\d{4}(?:\s*[–-]\s*(?:\d{4})?)?)\s+(→\s*)?(.+?)\s+(\d+|–|-)\s*\((\d+|–|-)\)\s*$/;
export type CareerRow = { years: string; club: string; apps: string; goals: string; loan: boolean; national: boolean };

export function careerRows(prompt: string): CareerRow[] {
  const rows: CareerRow[] = [];
  let national = false;
  for (const l of prompt.split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (/^reprezentacij[ae]\s*:?\s*$/i.test(l)) {
      national = true;
      continue;
    }
    const m = l.match(CAREER_ROW);
    if (m) rows.push({ years: m[1].replace(/\s/g, ''), loan: !!m[2] || /\(pos\.\)/.test(m[3]), club: m[3].replace(/\s*\(pos\.\)\s*/, '').trim(), apps: m[4], goals: m[5], national });
  }
  return rows;
}

/** Bodovi za karijeru: 10 ako pogodiš nakon prvog kluba, manje za svaki otkriveni (najmanje 2). */
export function careerPoints(revealed: number, total: number) {
  if (total <= 1) return 10;
  return Math.max(2, Math.round(10 - (8 * (revealed - 1)) / (total - 1)));
}

type CareerState = { revealed?: number; results?: { points: number; answer: string; typed: string; ok: boolean }[] };

export async function careerView(userId: string, runId: number) {
  const run = await getRun(runId, userId);
  if (!run || run.game !== 'karijera') return null;
  const st = run.state as CareerState;
  const results = st.results ?? [];
  if (run.finished_at || run.current_index >= run.question_ids.length) return { done: true as const, score: run.score, results, total: run.question_ids.length };
  const q = await question(run.question_ids[run.current_index]);
  if (!q) return null;
  const rows = careerRows(q.prompt);
  const revealed = Math.min(rows.length, Math.max(1, st.revealed ?? 1));
  if (!run.q_started_at) await db().from('solo_runs').update({ q_started_at: new Date().toISOString() }).eq('id', runId);
  return { done: false as const, index: run.current_index, total: run.question_ids.length, rows: rows.slice(0, revealed), totalRows: rows.length, revealed, points: careerPoints(revealed, rows.length), score: run.score, results };
}

export async function careerReveal(userId: string, runId: number, index: number) {
  const run = await getRun(runId, userId);
  if (!run || run.finished_at || run.current_index !== index) return careerView(userId, runId);
  const q = await question(run.question_ids[index]);
  const rows = q ? careerRows(q.prompt) : [];
  const st = run.state as CareerState;
  const revealed = Math.min(rows.length, (st.revealed ?? 1) + 1);
  await db().from('solo_runs').update({ state: { ...st, revealed } }).eq('id', runId).eq('current_index', index);
  return careerView(userId, runId);
}

export async function careerGuess(userId: string, runId: number, index: number, typed: string) {
  const run = await getRun(runId, userId);
  if (!run || run.finished_at || run.current_index !== index) return null;
  const q = await question(run.question_ids[index]);
  if (!q) return null;
  const rows = careerRows(q.prompt);
  const st = run.state as CareerState;
  const revealed = Math.min(rows.length, Math.max(1, st.revealed ?? 1));
  const g = typed.trim() ? await gradeAnswer(q, typed.slice(0, 200), undefined, userId) : { verdict: 'wrong' as const };
  const ok = g.verdict === 'correct';
  const points = ok ? careerPoints(revealed, rows.length) : 0;
  const results = [...(st.results ?? []), { points, answer: q.answer, typed: typed.trim().slice(0, 80), ok }];
  const finished = index + 1 >= run.question_ids.length;
  const score = run.score + points;
  const { data: upd } = await db()
    .from('solo_runs')
    .update({ score, current_index: index + 1, q_started_at: null, state: { revealed: 1, results }, finished_at: finished ? new Date().toISOString() : null })
    .eq('id', runId)
    .eq('current_index', index)
    .select('id');
  if (!upd?.length) return null;
  // pogodak s malo otkrivenih klubova vrijedi više (znao je bolje)
  await rate(userId, 'quiz', 'q', q.id, ok ? 0.5 + 0.5 * (points / Math.max(1, careerPoints(1, rows.length))) : 0);
  const record = finished ? await finishRun(run, score) : false;
  return { ok, points, answer: q.answer, explanation: q.explanation, allRows: rows, finished, score, record };
}

// ───────────────────────── Imenuj postavu (Top lista) ─────────────────────────

export async function lineupView(userId: string, runId: number) {
  const run = await getRun(runId, userId);
  if (!run || run.game !== 'toplista') return null;
  const q = await question(run.question_ids[0]);
  if (!q?.lineup) return null;
  const found = ((run.state as { found?: number[] }).found ?? []) as number[];
  const done = !!run.finished_at;
  const started = run.q_started_at;
  const remainingMs = started ? Math.max(0, LINEUP_MS - (Date.now() - new Date(started).getTime())) : LINEUP_MS;
  const players = q.lineup.players.map((p, i) => ({ number: p.number, name: done || found.includes(i) ? p.name : '', found: found.includes(i) }));
  return { title: q.lineup.title ?? q.prompt, formation: q.lineup.formation, players, found: found.length, total: players.length, started: !!started, remainingMs, done, score: run.score };
}

export async function lineupStart(userId: string, runId: number) {
  const run = await getRun(runId, userId);
  if (run && !run.q_started_at && !run.finished_at) await db().from('solo_runs').update({ q_started_at: new Date().toISOString() }).eq('id', runId);
  return lineupView(userId, runId);
}

/** Jedan upisani igrač: provjera kodom (prezime je dovoljno), bez AI-ja. */
export async function lineupTry(userId: string, runId: number, typed: string) {
  const run = await getRun(runId, userId);
  if (!run || run.finished_at || !run.q_started_at) return lineupView(userId, runId);
  if (Date.now() - new Date(run.q_started_at).getTime() > LINEUP_MS + GRACE_MS) return lineupFinish(userId, runId);
  const q = await question(run.question_ids[0]);
  if (!q?.lineup) return null;
  const found = new Set(((run.state as { found?: number[] }).found ?? []) as number[]);
  const hit = q.lineup.players.findIndex((p, i) => !found.has(i) && checkText(typed, p.name, []).verdict === 'correct');
  if (hit >= 0) {
    found.add(hit);
    await db().from('solo_runs').update({ state: { found: [...found] }, score: found.size }).eq('id', runId);
  }
  const view = await lineupView(userId, runId);
  if (view && found.size >= q.lineup.players.length) return lineupFinish(userId, runId);
  return view ? { ...view, hit: hit >= 0 } : null;
}

export async function lineupFinish(userId: string, runId: number) {
  const run = await getRun(runId, userId);
  if (run && !run.finished_at) {
    const { data: upd } = await db().from('solo_runs').update({ finished_at: new Date().toISOString() }).eq('id', runId).is('finished_at', null).select('id');
    if (upd?.length) {
      const total = (await question(run.question_ids[0]))?.lineup?.players?.length ?? 11;
      await rate(userId, 'quiz', 'q', run.question_ids[0], run.score / Math.max(1, total));
      const record = await finishRun(run, run.score);
      const v = await lineupView(userId, runId);
      return v ? { ...v, record } : null;
    }
  }
  return lineupView(userId, runId);
}

// ───────────────────────── Rekordi ─────────────────────────

export async function soloRecords(userId: string, teamId: number | null) {
  const admin = db();
  const [{ data: mine }, { data: team }] = await Promise.all([
    admin.from('solo_runs').select('game,score').eq('user_id', userId).is('duel_id', null).not('finished_at', 'is', null),
    teamId ? admin.from('solo_runs').select('game,score,user_id').eq('team_id', teamId).is('duel_id', null).not('finished_at', 'is', null).order('score', { ascending: false }).limit(500) : Promise.resolve({ data: [] as { game: string; score: number; user_id: string }[] }),
  ]);
  const out = {} as Record<SoloGame, { mine: number; team: { score: number; user_id: string } | null; played: number }>;
  for (const g of SOLO_GAMES) {
    const m = (mine ?? []).filter((r) => r.game === g);
    const t = (team ?? []).find((r) => r.game === g);
    out[g] = { mine: m.reduce((a, r) => Math.max(a, r.score), 0), team: t ? { score: t.score, user_id: t.user_id } : null, played: m.length };
  }
  return out;
}
