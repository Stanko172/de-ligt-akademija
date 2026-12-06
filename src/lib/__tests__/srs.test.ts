import { describe, expect, it } from 'vitest';
import { applyResult } from '../srs';
import { pickDaily, type QuestionLite } from '../daily';
import { streak, topicStats } from '../progress';

const now = new Date('2026-12-04T12:00:00Z');
const days = (iso: string | null) => Math.round((+new Date(iso!) - +now) / 86400000);

describe('applyResult', () => {
  it('nisam → sutra, napola → 2 dana', () => {
    expect(days(applyResult(null, 'nisam', now).due_at)).toBe(1);
    expect(days(applyResult(null, 'napola', now).due_at)).toBe(2);
  });
  it('znao 7 → naučeno (2× zaredom), bez daljnjeg roka', () => {
    const a = applyResult(null, 'znao', now);
    expect(days(a.due_at)).toBe(7);
    const c = applyResult(a, 'znao', now);
    expect(c.due_at).toBeNull();
    expect(c.learned).toBe(true);
    expect(c.learned_at).toBe(now.toISOString());
    // naučeno se ne briše ni nakon promašaja
    const d = applyResult(c, 'nisam', now);
    expect(d.learned).toBe(false);
    expect(d.learned_at).toBe(now.toISOString());
  });
});

describe('pickDaily', () => {
  const qs: QuestionLite[] = Array.from({ length: 40 }, (_, i) => ({
    id: i + 1,
    topics: [i % 2 ? 'SP/EP' : 'Povijest'],
    created_at: '2026-01-01T00:00:00Z',
    published_at: i >= 35 ? '2026-12-01T00:00:00Z' : '2026-01-01T00:00:00Z',
  }));
  it('daje 10, bez nedavno točnih, s rokovima prvima', () => {
    const myReviews = new Map();
    // 1–6: rok prošao
    for (let id = 1; id <= 6; id++) myReviews.set(id, { ...applyResult(null, 'nisam', new Date('2026-12-01T12:00:00Z')) });
    // 7: točno prije 2 dana → ne smije
    myReviews.set(7, applyResult(null, 'znao', new Date('2026-12-02T12:00:00Z')));
    const picks = pickDaily({ now, questions: qs, myReviews, teamKnown: new Map(), weakTopics: ['Povijest'], focusTopics: [] });
    expect(picks).toHaveLength(10);
    expect(picks.map((p) => p.id)).not.toContain(7);
    expect(picks.filter((p) => p.reason === 'ponavljanje')).toHaveLength(4);
    expect(picks.filter((p) => p.reason === 'aktualno').length).toBeGreaterThan(0);
    expect(new Set(picks.map((p) => p.id)).size).toBe(10);
  });
  it('miješa vrste i teme: najviše pola otvorenih, dva zaredom nisu iste vrste kad se može', () => {
    const fmts = ['Otvoreno', 'Otvoreno', 'Otvoreno', 'Karijera', 'Postava', 'Asocijacija', 'Tragovi', 'ABC'];
    const mixed: QuestionLite[] = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, topics: [['SP/EP', 'Povijest', 'Europske lige'][i % 3]], format: fmts[i % fmts.length], created_at: '2026-01-01T00:00:00Z', published_at: null }));
    const picks = pickDaily({ now, questions: mixed, myReviews: new Map(), teamKnown: new Map(), weakTopics: [], focusTopics: [] });
    const f = picks.map((p) => mixed[p.id - 1].format);
    expect(f.filter((x) => x === 'Otvoreno').length).toBeLessThanOrEqual(5);
    expect(new Set(f).size).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < f.length; i++) expect(f[i]).not.toBe(f[i - 1]);
  });
  it('naučeno se više ne prikazuje', () => {
    const myReviews = new Map();
    const a = applyResult(null, 'znao', new Date('2026-11-01T12:00:00Z'));
    myReviews.set(1, applyResult(a, 'znao', new Date('2026-11-10T12:00:00Z')));
    const picks = pickDaily({ now, questions: qs, myReviews, teamKnown: new Map(), weakTopics: [], focusTopics: [], size: 40 });
    expect(picks.map((p) => p.id)).not.toContain(1);
  });
  it('pitanja koja 2 druga člana znaju idu na kraj', () => {
    const teamKnown = new Map(qs.map((q) => [q.id, q.id <= 30 ? 2 : 0]));
    const picks = pickDaily({ now, questions: qs, myReviews: new Map(), teamKnown, weakTopics: [], focusTopics: [] });
    expect(picks.every((p) => p.id > 30)).toBe(true);
  });
});

describe('progress', () => {
  it('nova pitanja ne ruše postotak, razine rastu', () => {
    const qt = new Map([[1, ['SP/EP']], [2, ['SP/EP']], [3, ['SP/EP']], [4, ['SP/EP']], [5, ['SP/EP']], [6, ['SP/EP']]]);
    const reviews = [1, 2, 3, 4, 5].map((id) => ({ question_id: id, learned: id <= 2, learned_at: id <= 2 ? 'x' : null, correct_streak: id <= 2 ? 3 : 1 }));
    const [s] = topicStats(['SP/EP'], qt, reviews);
    expect(s.seen).toBe(5);
    expect(s.learned).toBe(2);
    expect(s.level).toBe('Jak'); // (2 + 3×1/2)/5 = 0.7 (naučeno nakon 2 točna)
    expect(s.next?.level).not.toBe('Jak');
  });
  it('niz dana', () => {
    const d = ['2026-12-04T08:00:00Z', '2026-12-03T20:00:00Z', '2026-12-02T10:00:00Z', '2026-11-29T10:00:00Z'];
    expect(streak(d, now)).toBe(3);
    expect(streak(d.slice(1), now)).toBe(2);
  });
});
