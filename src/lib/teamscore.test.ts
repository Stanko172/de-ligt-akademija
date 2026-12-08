import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('./supabase/admin', () => ({ createAdminClient: () => ({}) }));
const { teamWeekScore } = await import('./daily-quiz');

describe('ljestvica ekipa', () => {
  it('mala ekipa sa sretnim danom ne pobjeđuje veliku aktivnu', () => {
    const mala = teamWeekScore([900], 3); // 1 od 3 igrao
    const velika = teamWeekScore([600, 550, 500, 500, 450, 400, 300], 10);
    expect(mala).toBe(300);
    expect(velika).toBe(520);
    expect(velika).toBeGreaterThan(mala);
  });
  it('računa se 5 najboljih', () => {
    expect(teamWeekScore([100, 100, 100, 100, 100, 0, 0], 7)).toBe(100);
  });
});
