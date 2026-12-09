import { GAMES } from './games';

/**
 * Analitika korištenja: zajednička pravila za klijent i server.
 * Bilježimo samo koje se stranice otvaraju, početak sesije (uređaj) i greške u pregledniku –
 * bez sadržaja odgovora, bez vanjskih servisa.
 */

export const EVENT_NAMES = ['view', 'session', 'error'] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export type ClientEvent = { name: EventName; path?: string; props?: Record<string, unknown> };

/** Dinamički dijelovi adrese (id-evi, kodovi) postaju „:id”, da se stranice mogu zbrajati. */
export function normalizePath(path: string): string {
  const clean = path.split(/[?#]/)[0] || '/';
  const parts = clean.split('/').map((seg) => {
    if (!seg) return seg;
    if (/^\d+$/.test(seg)) return ':id';
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(seg)) return ':id';
    if (seg.length >= 6 && /\d/.test(seg) && /^[A-Za-z0-9_-]+$/.test(seg)) return ':id';
    return seg;
  });
  const out = parts.join('/').replace(/\/+$/, '');
  return (out || '/').slice(0, 120);
}

/** Ono što dolazi s klijenta: provjeri ime, skrati tekst, ograniči broj. */
export function sanitizeEvents(raw: unknown, max = 20): ClientEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: ClientEvent[] = [];
  for (const e of raw.slice(0, max)) {
    if (!e || typeof e !== 'object') continue;
    const { name, path, props } = e as { name?: unknown; path?: unknown; props?: unknown };
    if (typeof name !== 'string' || !(EVENT_NAMES as readonly string[]).includes(name)) continue;
    const p: Record<string, unknown> = {};
    if (props && typeof props === 'object' && !Array.isArray(props)) {
      for (const [k, v] of Object.entries(props).slice(0, 8)) {
        if (typeof v === 'boolean' || typeof v === 'number') p[k.slice(0, 30)] = v;
        else if (typeof v === 'string') p[k.slice(0, 30)] = v.slice(0, 300);
      }
    }
    out.push({ name: name as EventName, path: typeof path === 'string' ? normalizePath(path) : undefined, props: Object.keys(p).length ? p : undefined });
  }
  return out;
}

/** Nazivi dijelova aplikacije za dashboard. */
export const FEATURE_LABELS: Record<string, string> = {
  trening: 'Trening pitanja',
  dnevni_kviz: 'Dnevni kviz',
  duel: 'Dueli 1 na 1',
  kviz_ekipe: 'Kvizovi ekipe (igranje)',
  kviz_ekipe_autor: 'Kvizovi ekipe (sastavljanje)',
  'stranica:pocetna': 'Početna (otvaranja)',
  'stranica:ekipa': 'Ekipa i ljestvice (otvaranja)',
  'stranica:profil': 'Profil (otvaranja)',
  'stranica:obavijesti': 'Obavijesti (otvaranja)',
  'stranica:igre': 'Igre – izbornik (otvaranja)',
  'stranica:kviz': 'Kviz – stranice (otvaranja)',
  'stranica:trening': 'Trening – stranice (otvaranja)',
  'stranica:igraj': 'Igranje – ekrani (otvaranja)',
  'stranica:dojam': 'Javi dojam (otvaranja)',
};

export function featureLabel(f: string) {
  if (f.startsWith('igra:')) return gameLabel(f.slice(5));
  return FEATURE_LABELS[f] ?? (f.startsWith('stranica:') ? `/${f.slice(9)} (otvaranja)` : f);
}

export function gameLabel(id: string) {
  return GAMES.find((g) => g.id === id)?.label ?? id;
}
