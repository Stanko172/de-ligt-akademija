import 'server-only';
import { rate, verdictY } from './skill';
import { QUESTION_FIELDS, type Question } from './data';
import { gradeAnswer, GRACE_MS, hideAnswers, timeLimitMs } from './grade';
import { answerPoints, dayStreak, daysInMonth, localDay, monthStandings, prevMonth, rankDay, type Play } from './league';
import { createAdminClient } from './supabase/admin';
import { BASE_SKILL, questionPrior } from './skill';
import { awardXp } from './xp-server';

export const DAILY_COUNT = 7;

type Lite = { id: number; format: string; kind: string | null; difficulty: number; rating: number | null; r: number };

/** Jednostavan nasumični generator sa sjemenom – isti dan uvijek daje isti izbor (ako se dvaput računa). */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Odabir 7 pitanja: od lakšeg prema težem, različiti formati i vrste, bez pitanja iz nedavnih dnevnih kvizova. */
export async function pickDailyQuestions(day: string): Promise<number[]> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 150 * 86400000).toISOString().slice(0, 10);
  const [{ data: recent }, all] = await Promise.all([
    admin.from('daily_quizzes').select('question_ids').gte('day', since),
    (async () => {
      const out: Lite[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await admin
          .from('questions')
          .select('id,format,kind,difficulty,rating')
          .eq('status', 'active')
          .or('quality.is.null,quality->>verdict.neq.sumnjivo')
          .order('id')
          .range(from, from + 999);
        out.push(...((data as Lite[]) ?? []).map((q) => ({ ...q, r: q.rating ?? questionPrior(q.difficulty) })));
        if (!data || data.length < 1000) return out;
      }
    })(),
  ]);
  const used = new Set((recent ?? []).flatMap((r) => r.question_ids as number[]));
  const pool = all.filter((q) => !used.has(q.id) && q.format !== 'Transfer put');
  const rnd = seeded(day);
  const chosen: Lite[] = [];
  const kinds = new Set<string>();

  const take = (ok: (q: Lite) => boolean) => {
    const cands = pool.filter((q) => ok(q) && !chosen.includes(q));
    const fresh = cands.filter((q) => !kinds.has(q.kind ?? ''));
    const list = fresh.length ? fresh : cands;
    if (!list.length) return;
    const q = list[Math.floor(rnd() * list.length)];
    chosen.push(q);
    kinds.add(q.kind ?? '');
  };

  // Dnevni kviz je isti za sve, pa ga slažemo za tipičnog igrača aplikacije (iskusni kvizaš, razina 1100):
  // zagrijavanje malo ispod te razine → sve teže → zadnje pitanje za najbolje.
  const near = (lo: number, hi: number) => (q: Lite) => q.r >= BASE_SKILL + lo && q.r < BASE_SKILL + hi;
  take((q) => (q.format === 'ABC' || q.format === 'Otvoreno') && near(-200, 0)(q));
  take((q) => q.format === 'Otvoreno' && near(-50, 100)(q));
  take((q) => q.format === 'Karijera' && near(-100, 150)(q));
  take((q) => (q.format === 'Slika' || q.format === 'Otvoreno') && near(0, 150)(q));
  take((q) => q.format === 'Postava' && near(-100, 200)(q));
  take((q) => ['Tragovi', 'Nabrajanje', 'Damoklov mač', 'Asocijacija'].includes(q.format) && near(50, 250)(q));
  take((q) => (q.format === 'Otvoreno' || q.format === 'ABC') && q.r >= BASE_SKILL + 150);
  // ako nešto od gore nije našlo kandidata, dopuni bilo čime
  while (chosen.length < DAILY_COUNT && chosen.length < pool.length) take(() => true);
  return chosen.map((q) => q.id);
}

export async function getOrCreateDaily(day = localDay()) {
  const admin = createAdminClient();
  const { data } = await admin.from('daily_quizzes').select('day,question_ids').eq('day', day).maybeSingle();
  if (data) return data as { day: string; question_ids: number[] };
  const ids = await pickDailyQuestions(day);
  await admin.from('daily_quizzes').upsert({ day, question_ids: ids }, { onConflict: 'day', ignoreDuplicates: true });
  const { data: again } = await admin.from('daily_quizzes').select('day,question_ids').eq('day', day).single();
  return again as { day: string; question_ids: number[] };
}

export type Answer = { verdict: 'correct' | 'partial' | 'wrong'; points: number; ms: number; typed?: string };

export type PlayRow = {
  day: string;
  user_id: string;
  team_id: number | null;
  current_index: number;
  q_started_at: string | null;
  answers: Answer[];
  score: number;
  correct: number;
  started_at: string;
  finished_at: string | null;
};

export async function myPlay(userId: string, day = localDay()) {
  const { data } = await createAdminClient().from('daily_plays').select('*').eq('day', day).eq('user_id', userId).maybeSingle<PlayRow>();
  return data;
}

async function questionById(id: number) {
  const { data } = await createAdminClient().from('questions').select(QUESTION_FIELDS).eq('id', id).single<Question>();
  return data;
}

export type OpenResult =
  | { done: true }
  | { done?: false; index: number; total: number; question: Question; limitMs: number; remainingMs: number; score: number; answers: Answer[] };

/** Otvori pitanje `index`. Vrijeme kreće na serveru – osvježavanje stranice ne resetira sat. */
export async function openDailyQuestion(userId: string, teamId: number | null, index: number): Promise<OpenResult> {
  const admin = createAdminClient();
  const today = localDay();
  // dnevni kviz i moja igra paralelno (jedan krug do baze manje)
  const [daily, existing] = await Promise.all([getOrCreateDaily(today), myPlay(userId, today)]);
  let play = existing;
  if (!play) {
    await admin.from('daily_plays').upsert({ day: daily.day, user_id: userId, team_id: teamId }, { onConflict: 'day,user_id', ignoreDuplicates: true });
    play = await myPlay(userId, daily.day);
  }
  if (!play || play.finished_at || play.current_index >= daily.question_ids.length) return { done: true };
  const i = play.current_index; // klijent ne bira pitanje – uvijek sljedeće neodgovoreno
  void index;
  let started = play.q_started_at;
  const startWrite = started ? null : (started = new Date().toISOString());
  const [raw] = await Promise.all([
    questionById(daily.question_ids[i]),
    startWrite ? admin.from('daily_plays').update({ q_started_at: startWrite }).eq('day', daily.day).eq('user_id', userId) : null,
  ]);
  if (!raw) return { done: true };
  const q = raw;
  const limitMs = timeLimitMs(q.format);
  const remainingMs = Math.max(0, limitMs - (Date.now() - new Date(started).getTime()));
  return { index: i, total: daily.question_ids.length, question: hideAnswers(q), limitMs, remainingMs, score: play.score, answers: play.answers };
}

export type AnswerResult = {
  verdict: 'correct' | 'partial' | 'wrong';
  points: number;
  score: number;
  reason?: string;
  byAi?: boolean;
  listHits?: number[];
  colHits?: boolean[];
  question: Question;
  finished: boolean;
  timedOut: boolean;
};

export async function answerDailyQuestion(userId: string, index: number, typed: string, slots?: string[]): Promise<AnswerResult | null> {
  const admin = createAdminClient();
  const today = localDay();
  const [daily, play] = await Promise.all([getOrCreateDaily(today), myPlay(userId, today)]);
  if (!play || play.finished_at || play.current_index !== index || !play.q_started_at) return null;
  const raw = await questionById(daily.question_ids[index]);
  if (!raw) return null;
  const q = raw;
  const limitMs = timeLimitMs(q.format);
  const elapsed = Date.now() - new Date(play.q_started_at).getTime();
  const timedOut = elapsed > limitMs + GRACE_MS;
  const g = timedOut ? { verdict: 'wrong' as const, byAi: false } : await gradeAnswer(q, typed.slice(0, 600), slots?.map((s) => s.slice(0, 120)), userId);
  const points = answerPoints(g.verdict, Math.min(elapsed, limitMs), limitMs);
  const answers = [...play.answers, { verdict: g.verdict, points, ms: Math.min(elapsed, limitMs), typed: typed.trim().slice(0, 200) || undefined }];
  const score = play.score + points;
  const correct = play.correct + (g.verdict === 'correct' ? 1 : 0);
  const finished = index + 1 >= daily.question_ids.length;
  // uvjet na current_index sprječava dvostruko brojanje istog pitanja (dvoklik, dva taba)
  const { data: updated } = await admin
    .from('daily_plays')
    .update({ answers, score, correct, current_index: index + 1, q_started_at: null, finished_at: finished ? new Date().toISOString() : null })
    .eq('day', daily.day)
    .eq('user_id', userId)
    .eq('current_index', index)
    .select('day');
  if (!updated?.length) return null;
  await rate(userId, 'quiz', 'q', q.id, verdictY(g.verdict));
  if (finished) {
    // XP: za odigran kviz (više za točne) i za niz dana zaredom
    await awardXp(userId, 'daily_quiz', 40 + 10 * correct, daily.day, play.team_id);
    const days = (await myDailyHistory(userId)).map((h) => h.day);
    const streak = dayStreak(days, daily.day);
    if (streak >= 2) await awardXp(userId, 'daily_streak', 5 * Math.min(streak, 10), daily.day, play.team_id);
  }
  return { verdict: g.verdict, points, score, reason: 'reason' in g ? g.reason : undefined, byAi: g.byAi, listHits: 'listHits' in g ? g.listHits : undefined, colHits: 'colHits' in g ? g.colHits : undefined, question: q, finished, timedOut };
}

// ───────────────────────── Ljestvice ─────────────────────────

export type Member = { id: string; display_name: string };

export async function teamPlays(teamId: number, fromDay: string, toDay: string) {
  const { data } = await createAdminClient()
    .from('daily_plays')
    .select('day,user_id,score,correct,finished_at')
    .eq('team_id', teamId)
    .gte('day', fromDay)
    .lte('day', toDay)
    .not('finished_at', 'is', null);
  return (data ?? []) as Play[];
}

/** Kapetan prošlog mjeseca (upiše se jednom, kad mjesec završi). */
export async function captainFor(teamId: number, month: string): Promise<{ user_id: string | null; points: number } | null> {
  const admin = createAdminClient();
  const key = `${month}-01`;
  const { data } = await admin.from('team_captains').select('user_id,points').eq('team_id', teamId).eq('month', key).maybeSingle();
  if (data) return data;
  if (month >= localDay().slice(0, 7)) return null; // mjesec još traje
  const last = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const plays = await teamPlays(teamId, `${month}-01`, last);
  const top = monthStandings(plays, month, last)[0];
  if (!top) return null;
  await admin.from('team_captains').upsert({ team_id: teamId, month: key, user_id: top.user_id, points: top.points }, { onConflict: 'team_id,month', ignoreDuplicates: true });
  return { user_id: top.user_id, points: top.points };
}

export async function currentCaptain(teamId: number | null) {
  if (!teamId) return null;
  return captainFor(teamId, prevMonth(localDay().slice(0, 7)));
}

export async function hallOfFame(teamId: number) {
  const { data } = await createAdminClient().from('team_captains').select('month,user_id,points').eq('team_id', teamId).order('month', { ascending: false }).limit(24);
  return (data ?? []) as { month: string; user_id: string | null; points: number }[];
}

/** Pobjednik dana u ekipi (zvjezdica ⭐ do ponoći). */
export function dayWinner(plays: Play[], day: string) {
  return rankDay(plays.filter((p) => p.day === day))[0]?.user_id ?? null;
}

/** Postotak igrača (svih ekipa) koje si danas pobijedio. */
export async function percentileToday(score: number, day = localDay()) {
  const admin = createAdminClient();
  const [{ count: total }, { count: below }] = await Promise.all([
    admin.from('daily_plays').select('user_id', { count: 'exact', head: true }).eq('day', day).not('finished_at', 'is', null),
    admin.from('daily_plays').select('user_id', { count: 'exact', head: true }).eq('day', day).not('finished_at', 'is', null).lt('score', score),
  ]);
  if (!total || total < 2) return null;
  return Math.round(((below ?? 0) / (total - 1)) * 100);
}

/** Ljestvica ekipa ovaj tjedan.
 *  Pošteno prema velikim i malim ekipama: za svakog člana prosjek njegovih dnevnih rezultata,
 *  a ekipa = prosjek 5 najboljih članova (ekipa s manje aktivnih članova dobiva nule za prazna mjesta).
 *  Na ljestvici su samo ekipe s barem 3 člana. */
export const TEAM_TOP = 5;
export const TEAM_MIN_MEMBERS = 3;

export function teamWeekScore(memberAvgs: number[], teamSize: number) {
  const k = Math.min(TEAM_TOP, Math.max(1, teamSize));
  const top = [...memberAvgs].sort((a, b) => b - a).slice(0, k);
  return Math.round(top.reduce((s, x) => s + x, 0) / k);
}

export async function teamsThisWeek() {
  const admin = createAdminClient();
  const now = new Date(localDay() + 'T12:00:00Z');
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  const from = monday.toISOString().slice(0, 10);
  const [{ data: plays }, { data: teams }, { data: people }] = await Promise.all([
    admin.from('daily_plays').select('team_id,user_id,score').gte('day', from).not('finished_at', 'is', null).not('team_id', 'is', null),
    admin.from('teams').select('id,name').eq('status', 'active'),
    admin.from('profiles').select('team_id').not('team_id', 'is', null),
  ]);
  const size = new Map<number, number>();
  for (const p of people ?? []) size.set(p.team_id, (size.get(p.team_id) ?? 0) + 1);
  const perUser = new Map<string, { team: number; sum: number; n: number }>();
  for (const p of plays ?? []) {
    const u = perUser.get(p.user_id) ?? { team: p.team_id, sum: 0, n: 0 };
    u.sum += p.score;
    u.n++;
    perUser.set(p.user_id, u);
  }
  const byTeam = new Map<number, number[]>();
  for (const u of perUser.values()) byTeam.set(u.team, [...(byTeam.get(u.team) ?? []), u.sum / u.n]);
  const names = new Map((teams ?? []).map((t) => [t.id, t.name]));
  return [...byTeam.entries()]
    .filter(([id]) => names.has(id) && (size.get(id) ?? 0) >= TEAM_MIN_MEMBERS)
    .map(([id, avgs]) => ({ id, name: names.get(id)!, avg: teamWeekScore(avgs, size.get(id) ?? avgs.length), active: avgs.length, size: size.get(id) ?? avgs.length }))
    .sort((a, b) => b.avg - a.avg);
}

/** Svi dani u kojima je igrač odigrao dnevni kviz (za niz i značke). */
export async function myDailyHistory(userId: string) {
  const { data } = await createAdminClient().from('daily_plays').select('day,score,correct').eq('user_id', userId).not('finished_at', 'is', null).order('day');
  return (data ?? []) as { day: string; score: number; correct: number }[];
}
