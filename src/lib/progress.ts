// Napredak po temama – mjeri savladanost, ne postotak točnih.
//   Svako viđeno pitanje vrijedi 0–1: naučeno = 1, dvaput zaredom znao = 2/3, jednom = 1/3.
//   Nova pitanja ne ulaze u postotak dok ih ne vidiš.
//   Razine: Jak ≥ 70 %, Solidno ≥ 40 %, inače Za učenje. Padovi se ne ističu.

import type { ReviewState } from './srs';
import { LEARNED_AFTER } from './srs';

export type Level = 'Jak' | 'Solidno' | 'Za učenje' | 'Tek počinješ';

export const LEVELS: { name: Exclude<Level, 'Tek počinješ'>; min: number }[] = [
  { name: 'Jak', min: 0.7 },
  { name: 'Solidno', min: 0.4 },
  { name: 'Za učenje', min: 0 },
];

export const MIN_SEEN = 5;

export function points(r: Pick<ReviewState, 'learned' | 'learned_at' | 'correct_streak'>) {
  if (r.learned) return 1;
  return Math.min(r.correct_streak, LEARNED_AFTER) / LEARNED_AFTER;
}

export type TopicStat = {
  topic: string;
  seen: number;
  learned: number;
  mastery: number; // 0–1
  level: Level;
  next: { level: Level; correctNeeded: number } | null;
};

export function topicStats(
  topics: readonly string[],
  questionTopics: Map<number, string[]>,
  reviews: (Pick<ReviewState, 'learned' | 'learned_at' | 'correct_streak'> & { question_id: number })[],
): TopicStat[] {
  return topics.map((topic) => {
    const rs = reviews.filter((r) => questionTopics.get(r.question_id)?.includes(topic));
    const seen = rs.length;
    const pts = rs.reduce((s, r) => s + points(r), 0);
    const learned = rs.filter((r) => r.learned_at).length;
    const mastery = seen ? pts / seen : 0;
    let level: Level = 'Tek počinješ';
    if (seen >= MIN_SEEN) level = LEVELS.find((l) => mastery >= l.min)!.name;
    let next: TopicStat['next'] = null;
    if (level !== 'Jak' && seen > 0) {
      const target = level === 'Solidno' ? LEVELS[0] : LEVELS[1];
      const needPts = target.min * Math.max(seen, MIN_SEEN) - pts;
      next = { level: target.name, correctNeeded: Math.max(1, Math.ceil(needPts * LEARNED_AFTER)) };
    }
    return { topic, seen, learned, mastery, level, next };
  });
}

/** Uzastopni dani treninga do danas (ili do jučer, ako danas još nije trenirao). */
export function streak(days: string[], today = new Date(), tz = 'Europe/Sarajevo'): number {
  const fmt = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: tz });
  const set = new Set(days.map((d) => fmt(new Date(d))));
  let n = 0;
  const cur = new Date(today);
  if (!set.has(fmt(cur))) cur.setDate(cur.getDate() - 1);
  while (set.has(fmt(cur))) {
    n++;
    cur.setDate(cur.getDate() - 1);
  }
  return n;
}

export function startOfWeek(now = new Date()) {
  const d = new Date(now);
  const day = (d.getDay() + 6) % 7; // ponedjeljak = 0
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}
