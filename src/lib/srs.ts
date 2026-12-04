// Ponavljanje s razmakom – dogovorena pravila:
//   Nisam  → sutra
//   Napola → za 2 dana
//   Znao   → 1. put 7 dana, 2. put 3 tjedna, 3. put "naučeno" (izlazi iz dnevnog treninga,
//            osim rijetke provjere za ~2 mjeseca)
// "Naučeno" (learned_at) se nikad ne briše, pa brojka naučenih samo raste.

export type Result = 'nisam' | 'napola' | 'znao';

export type ReviewState = {
  correct_streak: number;
  seen_count: number;
  last_result: Result | null;
  last_seen_at: string | null;
  last_correct_at: string | null;
  due_at: string | null;
  learned: boolean;
  learned_at: string | null;
};

const DAY = 24 * 60 * 60 * 1000;

export const INTERVALS = {
  nisam: 1,
  napola: 2,
  znao: [7, 21] as const,
  learnedCheck: 60,
};

export const LEARNED_AFTER = 3;

export function emptyReview(): ReviewState {
  return {
    correct_streak: 0,
    seen_count: 0,
    last_result: null,
    last_seen_at: null,
    last_correct_at: null,
    due_at: null,
    learned: false,
    learned_at: null,
  };
}

function addDays(now: Date, days: number) {
  return new Date(now.getTime() + days * DAY).toISOString();
}

export function applyResult(prev: ReviewState | null, result: Result, now = new Date()): ReviewState {
  const s = prev ?? emptyReview();
  const base = {
    ...s,
    seen_count: s.seen_count + 1,
    last_result: result,
    last_seen_at: now.toISOString(),
  };

  if (result === 'nisam') {
    return { ...base, correct_streak: 0, learned: false, due_at: addDays(now, INTERVALS.nisam) };
  }
  if (result === 'napola') {
    return { ...base, correct_streak: 0, learned: false, due_at: addDays(now, INTERVALS.napola) };
  }

  const streak = s.correct_streak + 1;
  const withCorrect = { ...base, correct_streak: streak, last_correct_at: now.toISOString() };
  if (streak >= LEARNED_AFTER) {
    return {
      ...withCorrect,
      learned: true,
      learned_at: s.learned_at ?? now.toISOString(),
      due_at: addDays(now, INTERVALS.learnedCheck),
    };
  }
  return { ...withCorrect, due_at: addDays(now, INTERVALS.znao[streak - 1]) };
}

/** Pitanje točno odgovoreno u zadnjih 7 dana ne ide u trening. */
export function answeredRecently(r: Pick<ReviewState, 'last_correct_at'> | undefined, now = new Date()) {
  if (!r?.last_correct_at) return false;
  return now.getTime() - new Date(r.last_correct_at).getTime() < 7 * DAY;
}

/** "Zna" ga – za timsku logiku (2 člana već znaju → niži prioritet). */
export function knows(r: Pick<ReviewState, 'correct_streak' | 'learned'> | undefined) {
  return !!r && (r.learned || r.correct_streak >= 1);
}
