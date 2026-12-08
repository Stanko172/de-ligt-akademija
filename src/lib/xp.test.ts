import { describe, expect, it } from 'vitest';
import { levelOf, starsLabel } from './xp';

describe('razine', () => {
  it('računa razinu i napredak', () => {
    expect(levelOf(0).name).toBe('Junior');
    expect(levelOf(199).name).toBe('Junior');
    expect(levelOf(200).name).toBe('Rezerva');
    expect(levelOf(400).progress).toBeCloseTo(0.5);
    expect(levelOf(400).toNext).toBe(200);
    expect(levelOf(99999).name).toBe('Legenda');
    expect(levelOf(99999).next).toBeNull();
  });
  it('zvjezdice nakon Legende', () => {
    expect(levelOf(6000).stars).toBe(0);
    expect(levelOf(8999).stars).toBe(0);
    expect(levelOf(9000).stars).toBe(1);
    expect(levelOf(9000).toNext).toBe(3000);
    expect(levelOf(15500).stars).toBe(3);
  });
});

describe('oznaka zvjezdica', () => {
  it('kratko za puno zvjezdica', () => {
    expect(starsLabel(0)).toBe('');
    expect(starsLabel(3)).toBe('★★★');
    expect(starsLabel(7)).toBe('★×7');
  });
});
