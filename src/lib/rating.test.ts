import { describe, expect, it } from 'vitest';
import { eloDeltas, expected } from './rating';

describe('Elo', () => {
  it('jednaki igrači: pobjeda +20 (novi), poraz −20', () => {
    expect(expected(1000, 1000)).toBeCloseTo(0.5);
    expect(eloDeltas(1000, 1000, 0, 0, 1)).toEqual({ da: 20, db: -20 });
  });
  it('pobjeda slabijeg nad jačim donosi više nego obrnuto', () => {
    const upset = eloDeltas(900, 1200, 20, 20, 1).da;
    const normal = eloDeltas(1200, 900, 20, 20, 1).da;
    expect(upset).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(0);
  });
  it('neriješeno pomiče prema sredini', () => {
    const { da, db } = eloDeltas(900, 1100, 20, 20, 0.5);
    expect(da).toBeGreaterThan(0);
    expect(db).toBeLessThan(0);
  });
  it('iskusni igrač se pomiče sporije', () => {
    expect(Math.abs(eloDeltas(1000, 1000, 30, 30, 1).da)).toBeLessThan(Math.abs(eloDeltas(1000, 1000, 0, 0, 1).da));
  });
});
