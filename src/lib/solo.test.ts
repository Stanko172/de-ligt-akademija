import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('./supabase/admin', () => ({ createAdminClient: () => ({}) }));
const { careerPoints, careerRows } = await import('./solo');

describe('pogodi karijeru', () => {
  it('bodovi padaju s otkrivenim klubovima', () => {
    expect(careerPoints(1, 6)).toBe(10);
    expect(careerPoints(6, 6)).toBe(2);
    expect(careerPoints(3, 5)).toBe(6);
  });
  it('čita redove karijere i reprezentaciju', () => {
    const rows = careerRows('Karijera:\n2005–2007 Real Madrid B 77 (4)\n2009–2010 → Mallorca (pos.) 33 (5)\n2012–2017 Fiorentina 165 (14)\nReprezentacija:\n2011 Španjolska 1 (0)');
    expect(rows.map((r) => [r.club, r.loan, r.national])).toEqual([
      ['Real Madrid B', false, false],
      ['Mallorca', true, false],
      ['Fiorentina', false, false],
      ['Španjolska', false, true],
    ]);
  });
});

import { sixtyScore } from './duels';
describe('60 sekundi bodovanje', () => {
  it('točno +1, netočno −1, ponovljeno 0, ne ispod 0', () => {
    expect(sixtyScore([{ verdict: 'correct' }, { verdict: 'correct' }, { verdict: 'wrong', reason: 'nikad prvak' }])).toBe(1);
    expect(sixtyScore([{ verdict: 'correct' }, { verdict: 'wrong', reason: 'ponovljeno' }])).toBe(1);
    expect(sixtyScore([{ verdict: 'wrong' }, { verdict: 'wrong' }])).toBe(0);
  });
});
