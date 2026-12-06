// Izbor dnevnog treninga (10 pitanja):
//   do 4 pitanja kojima je došao rok (ponavljanje)
//   3 iz slabih ili dodijeljenih tema
//   3 aktualna (nedavno dodana)
//   ostatak popuni novim pitanjima
// Biranje i redoslijed paze na raznolikost: miješaju se vrste pitanja (karijere, postave, asocijacije…) i teme,
// najviše pola otvorenih, a dva zaredom ne budu iste vrste ni teme kad god je moguće.
// Naučena pitanja (2× zaredom točno) se više nikad ne prikazuju.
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
    // naučeno (2× zaredom točno) se više nikad ne prikazuje
    if (r?.learned) return false;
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

  // ── raznolikost: prati vrste i teme već izabranih pitanja, pa biraj ono što ih najbolje miješa
  const byId = new Map(input.questions.map((q) => [q.id, q]));
  const fmt = (q: QuestionLite) => q.format ?? 'Otvoreno';
  const pickedQs = () => [...picked.keys()].map((id) => byId.get(id)!).filter(Boolean);
  // najviše pola otvorenih pitanja, ostale vrste najviše 3 (osim ako ih nema dovoljno drugih)
  const cap = (f: string) => (f === 'Otvoreno' ? Math.ceil(size / 2) : Math.max(2, Math.ceil(size * 0.3)));
  const diversity = (q: QuestionLite) => {
    const ps = pickedQs();
    const sameFmt = ps.filter((p) => fmt(p) === fmt(q)).length;
    const sameTopic = ps.filter((p) => p.topics[0] === q.topics[0]).length;
    return sameFmt * 2 + sameTopic + (sameFmt >= cap(fmt(q)) ? 50 : 0);
  };
  /** Kao take, ali svaki put uzme kandidata koji najviše doprinosi raznolikosti (vrsta, tema), uz timsku prednost. */
  const takeMixed = (list: QuestionLite[], n: number, reason: DailyPick['reason'], limit?: () => boolean) => {
    const pool = list.filter((q) => !picked.has(q.id));
    let added = 0;
    while (added < n && picked.size < size && pool.length && !(limit?.() ?? false)) {
      let best = 0;
      let bestScore = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const sc = teamPenalty(pool[i].id) * 10 + diversity(pool[i]) + i * 0.01 + rand() * 0.5;
        if (sc < bestScore) {
          bestScore = sc;
          best = i;
        }
      }
      const [q] = pool.splice(best, 1);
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
  const topicCount = () => [...picked.values()].filter((r) => r === 'slaba tema' || r === 'tvoja tema').length;
  takeMixed(topicPool.filter((q) => q.topics.some((t) => focus.has(t))), 3, 'tvoja tema', () => topicCount() >= 3);
  takeMixed(topicPool, 3, 'slaba tema', () => topicCount() >= 3);

  // 3) aktualno: nedavno objavljena, još neviđena
  const recent = eligible
    .filter((q) => !input.myReviews.has(q.id))
    .sort((a, b) => +new Date(b.published_at ?? b.created_at) - +new Date(a.published_at ?? a.created_at));
  const recentWindow = recent.filter((q) => now.getTime() - +new Date(q.published_at ?? q.created_at) < 30 * 86400000);
  takeMixed(recentWindow, 3, 'aktualno');

  // 4) popuni: neviđena, pa sve ostalo što nije naučeno
  const fresh = shuffle(eligible.filter((q) => !input.myReviews.has(q.id))).sort((a, b) => teamPenalty(a.id) - teamPenalty(b.id));
  takeMixed(fresh, size, 'novo');
  const rest = shuffle(eligible.filter(unseenOrWeak)).sort((a, b) => teamPenalty(a.id) - teamPenalty(b.id));
  takeMixed(rest, size, 'novo');

  return mixOrder([...picked.entries()].map(([id, reason]) => ({ id, reason })), byId, rand);
}

/**
 * Redoslijed treninga: promiješano, ali tako da dva zaredom ne budu iste vrste ni iste teme kad god je to moguće,
 * a ponavljanja (rok došao) raspoređena kroz trening umjesto da su sva na početku.
 */
function mixOrder(picks: DailyPick[], byId: Map<number, QuestionLite>, rand: () => number): DailyPick[] {
  const left = picks.map((p) => ({ p, q: byId.get(p.id), r: rand() }));
  const out: DailyPick[] = [];
  let prev: QuestionLite | undefined;
  let lastWasReview = false;
  while (left.length) {
    let best = 0;
    let bestScore = Infinity;
    left.forEach((c, i) => {
      const f = c.q?.format ?? 'Otvoreno';
      let sc = c.r;
      if (prev && f === (prev.format ?? 'Otvoreno')) sc += 3;
      if (prev && c.q?.topics[0] && c.q.topics[0] === prev.topics[0]) sc += 2;
      if (lastWasReview && c.p.reason === 'ponavljanje') sc += 1.5;
      if (sc < bestScore) {
        bestScore = sc;
        best = i;
      }
    });
    const [c] = left.splice(best, 1);
    out.push(c.p);
    prev = c.q;
    lastWasReview = c.p.reason === 'ponavljanje';
  }
  return out;
}

export function knownCounts(allReviews: { user_id: string; question_id: number; correct_streak: number; learned: boolean }[], exceptUser: string) {
  const m = new Map<number, number>();
  for (const r of allReviews) {
    if (r.user_id === exceptUser || !knows(r)) continue;
    m.set(r.question_id, (m.get(r.question_id) ?? 0) + 1);
  }
  return m;
}
