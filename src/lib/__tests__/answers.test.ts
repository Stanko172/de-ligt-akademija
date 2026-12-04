import { describe, expect, it } from 'vitest';
import { checkChoice, checkList, checkText, normalize } from '../answers';

describe('normalize', () => {
  it('skida kvačice, interpunkciju i zagrade', () => {
    expect(normalize('Mandžukić.')).toBe('mandzukic');
    expect(normalize('Đorđević')).toBe('dordevic');
    expect(normalize('  Bayern   München ')).toBe('bayern munchen');
    expect(normalize('Sandro Tonali (promašili Esposito)')).toBe('sandro tonali');
  });
});

describe('checkText', () => {
  const ok = (typed: string, answer: string, accepted: string[] = [], opts = {}) =>
    checkText(typed, answer, accepted, opts).verdict;

  it('prihvaća bez kvačica i velikih slova', () => {
    expect(ok('mandzukic', 'Mario Mandžukić')).toBe('correct');
    expect(ok('IBRAHIMOVIĆ', 'Zlatan Ibrahimović')).toBe('correct');
  });
  it('samo prezime je dovoljno', () => {
    expect(ok('Tonali', 'Sandro Tonali (promašili Pio Esposito i Bryan Cristante)')).toBe('correct');
    expect(ok('cisse', 'Djibril Cissé')).toBe('correct');
  });
  it('osim kad pitanje traži puno ime', () => {
    expect(ok('Kovač', 'Niko Kovač', [], { surnameOk: false })).not.toBe('correct');
  });
  it('tipfeleri', () => {
    expect(ok('Ibrahimovich', 'Zlatan Ibrahimović')).toBe('correct');
    expect(ok('Mandzukich', 'Mario Mandžukić')).toBe('correct');
  });
  it('kratki odgovori moraju biti točni', () => {
    expect(ok('Ajaks', 'Ajax')).toBe('wrong');
    expect(ok('Ajax', 'Ajax')).toBe('correct');
  });
  it('brojevi moraju biti točni', () => {
    expect(ok('24', '23')).toBe('wrong');
    expect(ok('23', '23')).toBe('correct');
  });
  it('varijante', () => {
    expect(ok('Man Utd', 'Manchester United', ['Man United', 'Man Utd', 'MUFC'])).toBe('correct');
    expect(ok('Bayern', 'Bayern München', ['Bayern', 'Bayern Munich'])).toBe('correct');
  });
  it('FC/NK se ignoriraju', () => {
    expect(ok('FC Thun', 'Thun')).toBe('correct');
    expect(ok('Široki Brijeg', 'NK Široki Brijeg')).toBe('correct');
  });
  it('odgovor iza zareza', () => {
    expect(ok('Beljo', 'Dion Drena Beljo, 31 gol')).toBe('correct');
  });
  it('potpuno krivo', () => {
    expect(ok('Modrić', 'Ivan Rakitić')).toBe('wrong');
  });
  it('siva zona ide AI sucu', () => {
    expect(ok('Kevin Prince', 'Kevin-Prince Boateng')).toBe('unsure');
    expect(ok('Laurent Blanc Francuska', 'Laurent Blanc')).toBe('unsure');
  });
});

describe('checkList', () => {
  const items = ['Modrić', 'Rebić', 'Rakitić', 'Badelj', 'Perišić', 'Mandžukić', 'Kramarić', 'Vida'].map((a) => ({ answer: a }));
  it('redoslijed nebitan, duplikati se ne broje', () => {
    const r = checkList(['vida', 'Perisic', 'perišić', 'Modric', 'Olić'], items);
    expect(r.hits).toEqual([0, 4, 7]);
    expect(r.wrong).toEqual(['Olić']);
  });
});

describe('checkChoice', () => {
  const opts = ['A) Bastoni', 'B) Barella', 'C) Cristante', 'D) Di Lorenzo'];
  it('slovo ili tekst', () => {
    expect(checkChoice('a', opts, 0)).toBe('correct');
    expect(checkChoice('A)', opts, 0)).toBe('correct');
    expect(checkChoice('b', opts, 0)).toBe('wrong');
    expect(checkChoice('bastoni', opts, 0)).toBe('correct');
  });
});
