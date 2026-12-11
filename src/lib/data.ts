import 'server-only';
import { questionPrior, skillOf } from './skill';
import type { SupabaseClient } from '@supabase/supabase-js';
import { knownCounts, pickDaily, type DailyPick, type QuestionLite } from './daily';
import { startOfWeek, streak, topicStats, type TopicStat } from './progress';
import type { ReviewState } from './srs';
import { localDay } from './league';
import { createAdminClient } from './supabase/admin';
import { TOPICS } from './topics';

export type Question = {
  id: number;
  prompt: string;
  answer: string;
  accepted: string[];
  explanation: string | null;
  format: string;
  /** vrsta: što pitanje pita (Karijera, Grb…) */
  kind?: string | null;
  options: string[] | null;
  correct_option: number | null;
  list_items: { answer: string; accepted?: string[] }[] | null;
  revealed_item: string | null;
  needs_full_name: boolean;
  image_url: string | null;
  topics: string[];
  trick: string | null;
  difficulty: number;
  source_url: string | null;
  source_label: string | null;
  verified: boolean;
  status: 'draft' | 'active' | 'archived' | 'flagged';
  origin: string;
  upload_id: number | null;
  created_at: string;
  published_at: string | null;
  /** Postava: igralište sa skrivenim igračima */
  lineup?: { title?: string; formation: string; players: { name: string; number?: number; hidden?: boolean }[] } | null;
  /** AI provjera kvalitete (samo admin ekrani je čitaju) */
  quality?: { verdict: string; note: string; checked_at: string } | null;
};

export const QUESTION_FIELDS =
  'id,prompt,answer,accepted,explanation,format,options,correct_option,list_items,revealed_item,needs_full_name,image_url,topics,trick,difficulty,source_url,source_label,verified,status,origin,upload_id,created_at,published_at,lineup,kind';

export type ReviewRow = ReviewState & { user_id: string; question_id: number };

export const DAILY_SIZE = 10;

function todayStart(tz = 'Europe/Sarajevo') {
  const now = new Date();
  const local = now.toLocaleString('en-US', { timeZone: tz });
  const diff = now.getTime() - new Date(local).getTime();
  const d = new Date(local);
  d.setHours(0, 0, 0, 0);
  return new Date(d.getTime() + diff);
}

export async function attemptsToday(sb: SupabaseClient, userId: string) {
  const { count } = await sb
    .from('attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', todayStart().toISOString());
  return count ?? 0;
}

/** Supabase vraća najviše 1000 redaka po upitu, pa čitamo u stranicama. */
async function fetchAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

// pitanja s oznakom "provjeri točnost" ne idu u trening dok ih generator ne provjeri
async function allActiveLite(sb: SupabaseClient) {
  return fetchAll<QuestionLite>((a, b) => createAdminClient().from('questions').select('id,topics,format,created_at,published_at,rating,difficulty').eq('status', 'active').or('quality.is.null,quality->>verdict.neq.sumnjivo').order('id').range(a, b));
}

/** Koliko pitanja u treningu ima svaki format (za ciljani trening po formatu). */
export async function activeFormatCounts(sb: SupabaseClient) {
  const counts = new Map<string, number>();
  for (const q of await allActiveLite(sb)) if (q.format) counts.set(q.format, (counts.get(q.format) ?? 0) + 1);
  return counts;
}

async function allReviews(sb: SupabaseClient) {
  return fetchAll<ReviewRow>((a, b) => sb.from('reviews').select('*').order('user_id').order('question_id').range(a, b));
}

async function myReviews(sb: SupabaseClient, userId: string) {
  return fetchAll<ReviewRow>((a, b) => sb.from('reviews').select('*').eq('user_id', userId).order('question_id').range(a, b));
}

export async function myTopicStats(sb: SupabaseClient, userId: string, questions?: QuestionLite[], reviews?: ReviewRow[]) {
  const [qs, all] = await Promise.all([questions ?? allActiveLite(sb), reviews ?? myReviews(sb, userId)]);
  const rs = all.filter((r) => r.user_id === userId);
  const qt = new Map(qs.map((q) => [q.id, q.topics]));
  return topicStats(TOPICS, qt, rs);
}

/** Dnevni trening; `extra` = dodatna runda nakon što je dnevna gotova. */
export async function buildTraining(
  sb: SupabaseClient,
  me: { id: string; focus_topics: string[] },
  opts: { extra?: boolean; topic?: string; format?: string } = {},
): Promise<{ questions: (Question & { reason: DailyPick['reason'] })[]; doneToday: number }> {
  const [qs, reviews, doneToday, todaysQuiz] = await Promise.all([
    allActiveLite(sb),
    allReviews(sb),
    attemptsToday(sb, me.id),
    // pitanja današnjeg dnevnog kviza ne idu u trening isti dan (da nitko ne dobije prednost)
    createAdminClient().from('daily_quizzes').select('question_ids').eq('day', localDay()).maybeSingle(),
  ]);
  const inQuiz = new Set((todaysQuiz.data?.question_ids as number[] | undefined) ?? []);
  const myReviews = new Map(reviews.filter((r) => r.user_id === me.id).map((r) => [r.question_id, r]));
  const stats = await myTopicStats(sb, me.id, qs, reviews);
  const weakTopics = stats
    .filter((s) => s.seen > 0)
    .sort((a, b) => a.mastery - b.mastery)
    .map((s) => s.topic);

  const remaining = opts.extra || opts.topic || opts.format ? DAILY_SIZE : Math.max(0, DAILY_SIZE - doneToday);
  if (remaining === 0) return { questions: [], doneToday };

  let pool = qs.filter((q) => !inQuiz.has(q.id) && (!opts.topic || q.topics.includes(opts.topic)) && (!opts.format || q.format === opts.format));
  // nova pitanja oko razine igrača (ne prelagana za znalce, ne preteška za početnike); ponavljanja ostaju sva
  const skill = await skillOf(me.id, 'quiz');
  const rOf = (q: QuestionLite) => ((q as { rating?: number | null }).rating ?? questionPrior((q as { difficulty?: number }).difficulty));
  const near = pool.filter((q) => !myReviews.has(q.id) && rOf(q) >= skill - 250 && rOf(q) <= skill + 300);
  if (near.length >= 30) {
    const keep = new Set(near.map((q) => q.id));
    pool = pool.filter((q) => myReviews.has(q.id) || keep.has(q.id));
  }
  const picks = pickDaily({
    questions: pool,
    myReviews,
    teamKnown: knownCounts(reviews, me.id),
    weakTopics: opts.topic ? [opts.topic] : weakTopics,
    focusTopics: me.focus_topics,
    size: remaining,
    seed: opts.extra ? Date.now() : undefined,
  });
  if (!picks.length) return { questions: [], doneToday };

  // pitanja (s odgovorima) čita server; članovi nemaju izravno pravo čitanja tablice pitanja
  const { data } = await createAdminClient().from('questions').select(QUESTION_FIELDS).eq('status', 'active').in('id', picks.map((p) => p.id));
  const byId = new Map(((data ?? []) as Question[]).map((q) => [q.id, q]));
  return {
    questions: picks.flatMap((p) => (byId.has(p.id) ? [{ ...byId.get(p.id)!, reason: p.reason }] : [])),
    doneToday,
  };
}

export async function trainingDays(sb: SupabaseClient, userId: string) {
  const since = new Date(Date.now() - 120 * 86400000).toISOString();
  const { data } = await sb.from('attempts').select('created_at').eq('user_id', userId).gte('created_at', since);
  return (data ?? []).map((a) => a.created_at as string);
}

export async function myStreak(sb: SupabaseClient, userId: string) {
  return streak(await trainingDays(sb, userId));
}

export type WeekRecap = {
  answered: number;
  correct: number;
  learnedThisWeek: number;
  days: number;
  learnedTotal: number;
  /** točno barem jednom, ali još nije naučeno (treba se potvrditi za 7 i 21 dan) */
  onTheWay: number;
};

export async function weekRecap(sb: SupabaseClient, userId: string): Promise<WeekRecap> {
  const since = startOfWeek().toISOString();
  const [{ data: att }, { data: rev }] = await Promise.all([
    sb.from('attempts').select('created_at,result').eq('user_id', userId).gte('created_at', since),
    sb.from('reviews').select('learned_at,correct_streak').eq('user_id', userId).or('learned_at.not.is.null,correct_streak.gt.0'),
  ]);
  const learned = (rev ?? []).filter((r) => r.learned_at);
  const days = new Set((att ?? []).map((a) => new Date(a.created_at).toLocaleDateString('en-CA', { timeZone: 'Europe/Sarajevo' })));
  return {
    answered: att?.length ?? 0,
    correct: (att ?? []).filter((a) => a.result === 'znao').length,
    learnedThisWeek: learned.filter((r) => r.learned_at >= since).length,
    learnedTotal: learned.length,
    onTheWay: (rev ?? []).filter((r) => !r.learned_at && r.correct_streak > 0).length,
    days: days.size,
  };
}

export type TeamMember = { id: string; display_name: string; stats: TopicStat[] };

export async function teamOverview(sb: SupabaseClient, teamId: number | null) {
  const [qs, reviews, { data: profiles }] = await Promise.all([
    allActiveLite(sb),
    allReviews(sb),
    sb.from('profiles').select('id,display_name').eq('team_id', teamId ?? -1).order('display_name'),
  ]);
  const qt = new Map(qs.map((q) => [q.id, q.topics]));
  const members: TeamMember[] = (profiles ?? []).map((p) => ({
    id: p.id,
    display_name: p.display_name,
    stats: topicStats(TOPICS, qt, reviews.filter((r) => r.user_id === p.id)),
  }));
  // slijepe točke: teme gdje nitko nije barem Solidno
  const blind = TOPICS.filter((t) => !members.some((m) => {
    const s = m.stats.find((x) => x.topic === t);
    return s && (s.level === 'Jak' || s.level === 'Solidno');
  }));
  const questionCount = new Map(TOPICS.map((t) => [t, qs.filter((q) => q.topics.includes(t)).length]));
  return { members, blind, questionCount };
}

export function daysUntil(iso: string) {
  const fmt = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Sarajevo' });
  const a = new Date(fmt(new Date()));
  const b = new Date(fmt(new Date(iso)));
  return Math.round((+b - +a) / 86400000);
}
