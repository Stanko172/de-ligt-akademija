import { describe, expect, it } from 'vitest';
import { hexFromStats } from './hexagon';

describe('šesterokut', () => {
  it('spaja teme i skalira 40–99', () => {
    const { axes } = hexFromStats(
      [
        { topic: 'Reprezentacije', seen: 4, mastery: 1 },
        { topic: 'SP/EP', seen: 4, mastery: 0 },
        { topic: 'Povijest', seen: 10, mastery: 1 },
        { topic: 'Domaći nogomet', seen: 1, mastery: 1 },
      ],
      [150, 150, 150, 150, 150],
    );
    const v = Object.fromEntries(axes.map((a) => [a.key, a.value]));
    expect(v.REP).toBe(70); // pola: 40 + 29.5
    expect(v.POV).toBe(99);
    expect(v.DOM).toBeNull(); // premalo odgovora
    expect(v.BRZ).toBe(99);
  });
  it('OVR tek s barem 3 poznate ocjene', () => {
    expect(hexFromStats([{ topic: 'Povijest', seen: 5, mastery: 0.5 }], []).ovr).toBeNull();
    const r = hexFromStats([{ topic: 'Povijest', seen: 5, mastery: 0 }, { topic: 'Europska natjecanja', seen: 5, mastery: 0 }], [100, 100, 100, 100, 100]);
    expect(r.ovr).toBe(40);
  });
});
