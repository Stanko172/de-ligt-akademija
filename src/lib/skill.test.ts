import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('./supabase/admin', () => ({ createAdminClient: () => ({}) }));
import { band, expected, pickRamp } from './skill';
import { applyFloor } from './skill';

describe('razina i težina', () => {
  it('jednaka razina i težina → 50 %', () => {
    expect(expected(1100, 1100)).toBeCloseTo(0.5);
    expect(expected(1100, 900)).toBeGreaterThan(0.7);
    expect(expected(1100, 1400)).toBeLessThan(0.2);
  });
  it('rampa ide od lakšeg prema težem oko razine', () => {
    const pool = Array.from({ length: 200 }, (_, i) => ({ id: i, rating: 700 + i * 5 }));
    const picked = pickRamp(pool, 1100, 10, { below: 200, above: 200, spread: 1 });
    expect(picked).toHaveLength(10);
    expect(new Set(picked.map((p) => p.id)).size).toBe(10);
    expect(picked[0].rating).toBeLessThan(picked[9].rating);
    expect(Math.abs(picked[0].rating - 900)).toBeLessThanOrEqual(5);
    expect(Math.abs(picked[9].rating - 1300)).toBeLessThanOrEqual(5);
  });
  it('mali skup – uzme koliko ima', () => {
    expect(pickRamp([{ id: 1, rating: 1000 }], 1100, 5)).toHaveLength(1);
  });
  it('oznake težine', () => {
    expect(band(800)).toBe(1);
    expect(band(1100)).toBe(3);
    expect(band(1400)).toBe(5);
  });
});

describe('applyFloor', () => {
  const r = (rating: number) => ({ rating });
  it('kad ima dovoljno teškog, vraća samo teško', () => {
    expect(applyFloor([r(800), r(950), r(1200), r(1000)], 2).map((x) => x.rating)).toEqual([950, 1200, 1000]);
  });
  it('kad nema dovoljno, dopuni najtežima od lakših', () => {
    expect(applyFloor([r(500), r(880), r(950), r(700)], 3).map((x) => x.rating)).toEqual([950, 880, 700]);
  });
});
