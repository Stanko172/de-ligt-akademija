import { describe, expect, it } from 'vitest';
import { insights, type Analytics } from './analytics-insights';

const base: Analytics = {
  days: 30,
  kpi: { users: 10, users_new: 0, users_new_prev: 0, teams: 2, teams_new: 0, dau: 3, wau: 8, wau_prev: 8, mau: 10, feedback_new: 0, errors: 0 },
  series: [], features: [], games: [],
  funnel: { registered: 0, played: 0, returned: 0, week2: 0, active7: 0 },
  teams: [], pages: [], devices: { sessions: 0, installed: 0, mobile: 0, guests: 0 }, errors: [], feedback: [],
  rating: { avg: null, n: 0 }, flags: 0,
};

describe('insights', () => {
  it('mirno kad je sve u redu', () => {
    expect(insights(base)).toEqual([]);
  });
  it('pad aktivnih i napuštene igre', () => {
    const r = insights({ ...base, kpi: { ...base.kpi, wau: 4 }, games: [{ game: 'bingo', started: 10, finished: 4, users: 5 }] });
    expect(r.map((x) => x.tone)).toEqual(['bad', 'warn']);
    expect(r[1].text).toContain('Bingo');
  });
  it('novi koji ne igraju i dio koji nitko ne koristi', () => {
    const now = Date.parse('2026-12-09T12:00:00Z');
    const r = insights({
      ...base,
      funnel: { registered: 5, played: 2, returned: 1, week2: 0, active7: 1 },
      features: [
        { feature: 'kviz_ekipe', users: 0, uses: 0, uses_prev: 4, last: '2026-10-01T00:00:00Z' },
        { feature: 'duel', users: 1, uses: 2, uses_prev: 0, last: '2026-11-20T00:00:00Z' },
        { feature: 'stranica:profil', users: 0, uses: 0, uses_prev: 9, last: null },
      ],
    }, now);
    const texts = r.map((x) => x.text).join(' | ');
    expect(texts).toContain('samo 2 je išta odigralo');
    expect(texts).toContain('Kvizovi ekipe (igranje): nitko');
    expect(texts).toContain('Dueli 1 na 1: koristi ga samo 1 od 10');
    expect(texts).not.toContain('Profil');
  });
});
