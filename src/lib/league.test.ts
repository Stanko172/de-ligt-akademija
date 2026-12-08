import { describe, expect, it } from 'vitest';
import { answerPoints, bestStreak, dayStreak, isFinaleDay, monthStandings, rankDay } from './league';

const p = (day: string, user_id: string, score: number, t = '10:00') => ({ day, user_id, score, finished_at: `${day}T${t}:00Z` });

describe('liga', () => {
  it('poredak dana: F1 bodovi, kod istih bodova prije završio je bolji', () => {
    const r = rankDay([p('2026-12-08', 'a', 500, '11:00'), p('2026-12-08', 'b', 500, '09:00'), p('2026-12-08', 'c', 100)]);
    expect(r.map((x) => [x.user_id, x.points])).toEqual([['b', 10], ['a', 8], ['c', 6]]);
  });

  it('zadnja 3 dana mjeseca su dvostruka', () => {
    expect(isFinaleDay('2026-12-29')).toBe(true);
    expect(isFinaleDay('2026-12-28')).toBe(false);
    expect(isFinaleDay('2026-02-26')).toBe(true);
    expect(rankDay([p('2026-12-31', 'a', 1)])[0].points).toBe(20);
  });

  it('računa se 20 najboljih dana', () => {
    const plays = Array.from({ length: 25 }, (_, i) => p(`2026-11-${String(i + 1).padStart(2, '0')}`, 'a', 100));
    const [a] = monthStandings(plays, '2026-11', '2026-12-01');
    expect(a.days).toBe(25);
    expect(a.points).toBe(200);
  });

  it('još može do kapetana: daleko iza na kraju mjeseca – ne može', () => {
    const plays = [
      ...Array.from({ length: 27 }, (_, i) => p(`2026-12-${String(i + 1).padStart(2, '0')}`, 'a', 900)),
      p('2026-12-01', 'b', 10),
    ];
    const s = monthStandings(plays, '2026-12', '2026-12-27');
    expect(s[0].user_id).toBe('a');
    expect(s.find((x) => x.user_id === 'b')!.canStillWin).toBe(false);
  });

  it('još može do kapetana: sredina mjeseca – može', () => {
    const plays = [p('2026-12-01', 'a', 900), p('2026-12-01', 'b', 100), p('2026-12-02', 'a', 900), p('2026-12-02', 'b', 100)];
    const s = monthStandings(plays, '2026-12', '2026-12-10');
    expect(s.find((x) => x.user_id === 'b')!.canStillWin).toBe(true);
  });

  it('niz dana', () => {
    expect(dayStreak(['2026-12-06', '2026-12-07', '2026-12-08'], '2026-12-08')).toBe(3);
    expect(dayStreak(['2026-12-06', '2026-12-07'], '2026-12-08')).toBe(2);
    expect(dayStreak(['2026-12-05'], '2026-12-08')).toBe(0);
    expect(bestStreak(['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07'])).toBe(3);
  });

  it('bodovi odgovora', () => {
    expect(answerPoints('correct', 0, 30000)).toBe(150);
    expect(answerPoints('correct', 30000, 30000)).toBe(100);
    expect(answerPoints('partial', 1000, 30000)).toBe(50);
    expect(answerPoints('wrong', 1000, 30000)).toBe(0);
  });
});
