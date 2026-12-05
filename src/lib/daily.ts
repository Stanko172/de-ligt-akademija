// Izbor dnevnog treninga (10 pitanja):
//   do 4 pitanja kojima je došao rok (ponavljanje)
//   3 iz slabih ili dodijeljenih tema
//   3 aktualna (nedavno dodana)
//   ostatak popuni novim pitanjima
// Nikad pitanje točno odgovoreno u zadnjih 7 dana.
// Timska logika: ako ga već znaju 2+ druga člana → niži prioritet;
// nepoznato pitanje ide prvo "vlasniku" teme.

import { answeredRecently, knows, type ReviewState } from './srs';

export type QuestionLite = {
  id: number;
  topics: string[];
  format?: string;
  published_at: string | null;
  created_at: string;
};

export type DailyInput = {
  now?: Date;
  questions: QuestionLite[];
  myReviews: Map<number, ReviewState>;
  /** koliko DRUGIH članova zna pitanje */
  teamKnown: Map<number, number>;
  /** teme gdje je član najslabiji (redom) */
  weakTopics: string[];
  /** teme koje je admin dodijelio članu */
  focusTopics: string[];
  size?: number;
  seed?: number;
};

export type DailyPick = { id: number; reason: 'ponavljanje' | 'slaba tema' | 'tvoja tema' | 'aktualno' | 'novo' };

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x100000000;
  };
}

export function dayKey(d: Date) {
  return Number(d.toISOString().slice(0, 10).replace(/-/g, ''));
}

export function pickDaily(input: DailyInput): DailyPick[] {
  const now = input.now ?? new Date();
  const size = input.size ?? 10;
  const rand = rng(input.seed ?? dayKey(now));
  const picked = new Map<number, DailyPick['reason']>();

  const eligible = input.questions.filter((q) => {
    const r = input.myReviews.get(q.id);
    if (answeredRecently(r, now)) return false;
    if (r?.learned && r.due_at && new Date(r.due_at) > now) return false;
    return true;
  });

  const teamPenalty = (id: number) => ((input.teamKnown.get(id) ?? 0) >= 2 ? 1 : 0);
  const shuffle = <T,>(arr: T[]) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const take = (list: QuestionLite[], n: number, reason: DailyPick['reason']) => {
    let added = 0;
    for (const q of list) {
      if (added >= n || picked.size >= size) break;
      if (picked.has(q.id)) continue;
      picked.set(q.id, reason);
      added++;
    }
  };

  // 1) rok je došao
  const due = eligible
    .filter((q) => {
      const r = input.myReviews.get(q.id);
      return r?.due_at && new Date(r.due_at) <= now;
    })
    .sort((a, b) => +new Date(input.myReviews.get(a.id)!.due_at!) - +new Date(input.myReviews.get(b.id)!.due_at!));
  take(due, 4, 'ponavljanje');

  const unseenOrWeak = (q: QuestionLite) => {
    const r = input.myReviews.get(q.id);
    return !r || (!r.learned && !(r.due_at && new Date(r.due_at) > now));
  };

  // 2) tvoje teme (vlasnik) + slabe teme
  const focus = new Set(input.focusTopics);
  const weak = new Set(input.weakTopics.slice(0, 3));
  const topicPool = shuffle(eligible.filter((q) => unseenOrWeak(q) && q.topics.some((t) => focus.has(t) || weak.has(t))))
    .sort((a, b) => {
      // nepoznato ekipi prvo ide vlasniku teme
      const ownA = a.topics.some((t) => focus.has(t)) && (input.teamKnown.get(a.id) ?? 0) === 0 ? 0 : 1;
      const ownB = b.topics.some((t) => focus.has(t)) && (input.teamKnown.get(b.id) ?? 0) === 0 ? 0 : 1;
      return ownA - ownB || teamPenalty(a.id) - teamPenalty(b.id);
    });
  for (const q of topicPool) {
    if ([...picked.values()].filter((r) => r === 'slaba tema' || r === 'tvoja tema').length >= 3) break;
    if (picked.has(q.id)) continue;
    picked.set(q.id, q.topics.some((t) => focus.has(t)) ? 'tvoja tema' : 'slaba tema');
  }

  // 3) aktualno: nedavno objavljena, još neviđena
  const recent = eligible
    .filter((q) => !input.myReviews.has(q.id))
    .sort((a, b) => +new Date(b.published_at ?? b.created_at) - +new Date(a.published_at ?? a.created_at));
  const recentWindow = recent.filter((q) => now.getTime() - +new Date(q.published_at ?? q.created_at) < 30 * 86400000);
  take(recentWindow, 3, 'aktualno');

  // 4) popuni: neviđena, pa sve ostalo što nije naučeno
  const fresh = shuffle(eligible.filter((q) => !input.myReviews.has(q.id))).sort((a, b) => teamPenalty(a.id) - teamPenalty(b.id));
  take(fresh, size, 'novo');
  const rest = shuffle(eligible.filter(unseenOrWeak)).sort((a, b) => teamPenalty(a.id) - teamPenalty(b.id));
  take(rest, size, 'novo');

  return [...picked.entries()].map(([id, reason]) => ({ id, reason }));
}

export function knownCounts(allReviews: { user_id: string; question_id: number; correct_streak: number; learned: boolean }[], exceptUser: string) {
  const m = new Map<number, number>();
  for (const r of allReviews) {
    if (r.user_id === exceptUser || !knows(r)) continue;
    m.set(r.question_id, (m.get(r.question_id) ?? 0) + 1);
  }
  return m;
}
