import { describe, expect, it } from 'vitest';
import { featureLabel, normalizePath, sanitizeEvents } from './analytics';

describe('normalizePath', () => {
  it('zamjenjuje id-eve i kodove', () => {
    expect(normalizePath('/igre/123')).toBe('/igre/:id');
    expect(normalizePath('/pozivnica/Ab12Cd34?x=1')).toBe('/pozivnica/:id');
    expect(normalizePath('/igraj/penali/9f1c2a3b-1111-2222-3333-444455556666')).toBe('/igraj/penali/:id');
    expect(normalizePath('/kviz/ekipa')).toBe('/kviz/ekipa');
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/ekipa/')).toBe('/ekipa');
  });
});

describe('sanitizeEvents', () => {
  it('propušta samo poznate događaje i skraćuje', () => {
    const r = sanitizeEvents([
      { name: 'view', path: '/igre/55' },
      { name: 'hack', path: '/x' },
      { name: 'error', props: { message: 'x'.repeat(500), nested: { a: 1 }, ok: true } },
      'smeće',
    ]);
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ name: 'view', path: '/igre/:id', props: undefined });
    expect((r[1].props!.message as string).length).toBe(300);
    expect(r[1].props!.nested).toBeUndefined();
    expect(r[1].props!.ok).toBe(true);
  });
  it('ograničava broj događaja', () => {
    expect(sanitizeEvents(Array.from({ length: 50 }, () => ({ name: 'view' })))).toHaveLength(20);
    expect(sanitizeEvents('nije niz')).toEqual([]);
  });
});

describe('featureLabel', () => {
  it('daje ljudske nazive', () => {
    expect(featureLabel('igra:visanize')).toBe('Viša ili niža');
    expect(featureLabel('dnevni_kviz')).toBe('Dnevni kviz');
    expect(featureLabel('stranica:nesto')).toBe('/nesto (otvaranja)');
  });
});
