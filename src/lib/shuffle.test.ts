import { describe, expect, it } from 'vitest';
import { playOrder, shuffleOptions } from './shuffle';

describe('raspored po igraču', () => {
  it('isti igrač dobije uvijek isti raspored, a raspored je permutacija', () => {
    const a = playOrder(7, 'ivan:2026-12-08');
    expect(playOrder(7, 'ivan:2026-12-08')).toEqual(a);
    expect([...a].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it('različiti igrači najčešće dobiju različit raspored', () => {
    const seen = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((u) => playOrder(7, `${u}:dan`).join()));
    expect(seen.size).toBeGreaterThan(3);
  });
  it('prvo i zadnje pitanje ostaju na mjestu kad se traži', () => {
    for (const u of ['a', 'b', 'c', 'd']) {
      const o = playOrder(7, u, { keepFirst: true, keepLast: true });
      expect(o[0]).toBe(0);
      expect(o[6]).toBe(6);
    }
  });
  it('ABC: točan odgovor prati izmiješane opcije', () => {
    const q = { format: 'ABC', options: ['A) Lyon', 'B) Metz', 'C) Monaco', 'D) Juve'], correct_option: 0 };
    for (const s of ['x', 'y', 'z']) {
      const m = shuffleOptions(q, s);
      expect(m.options![m.correct_option!]).toBe('Lyon');
      expect(m.options!.every((o) => !/^[A-H]\)/.test(o))).toBe(true);
    }
  });
});
