import 'server-only';
import { createAdminClient } from './supabase/admin';

/**
 * Razina igrača i težina sadržaja na istoj ljestvici (Elo/Rasch):
 *   P(točno) = 1 / (1 + 10^((težina − razina) / 400))
 * 1100 = tipičan korisnik aplikacije (iskusan kvizaš). Sadržaj od 1100 taj igrač zna u pola slučajeva.
 * Svaki odgovor (samo prvi put za isti sadržaj) pomakne obje vrijednosti – težine se same kalibriraju.
 */
export const BASE_SKILL = 1100;

export type Domain = 'quiz' | 'visanize' | 'redoslijed' | 'uljez' | 'veze' | 'bingo' | 'lanac';

const db = () => createAdminClient();

/** Početna težina pitanja dok nema odgovora (iz urednikove oznake 1–5). */
export const questionPrior = (difficulty: number | null | undefined) => 1000 + ((difficulty ?? 3) - 3) * 150;
/** Početna težina zapisa iz game_items (oznaka 1–3). */
export const itemPrior = (difficulty: number | null | undefined) => 950 + ((difficulty ?? 2) - 2) * 150;

/** Zabilježi ishod (y: 1 točno, 0.5 napola, 0 krivo). Nikad ne ruši igru. */
export async function rate(userId: string, domain: Domain, kind: 'q' | 'g', itemId: number | null, y: number, fixed?: number) {
  try {
    await db().rpc('rate_answer', { p_user: userId, p_domain: domain, p_kind: kind, p_item: itemId ?? 0, p_y: y, p_fixed: fixed ?? null });
  } catch (e) {
    console.error('rate_answer', e);
  }
}

export const verdictY = (v: string) => (v === 'correct' ? 1 : v === 'partial' ? 0.5 : 0);

export async function skillOf(userId: string | null | undefined, domain: Domain): Promise<number> {
  if (!userId) return BASE_SKILL;
  const { data } = await db().from('skills').select('rating,n').eq('user_id', userId).eq('domain', domain).maybeSingle();
  return data ? Number(data.rating) : BASE_SKILL;
}

/** Ciljna razina za igru: solo = igrač; dvoboj = prosjek oba (ako se zna protivnik). */
export async function targetSkill(domain: Domain, a: string | null | undefined, b?: string | null) {
  const [x, y] = await Promise.all([skillOf(a, domain), b ? skillOf(b, domain) : Promise.resolve(null)]);
  return y == null ? x : (x + y) / 2;
}

export const expected = (skill: number, rating: number) => 1 / (1 + Math.pow(10, (rating - skill) / 400));

type Rated = { id: number; rating: number };

/**
 * Odaberi n stavki čije težine prate rampu od (cilj − ispod) do (cilj + iznad).
 * Za svaku točku rampe uzme se nasumično jedna od nekoliko najbližih – raznolikost, a ne uvijek isto.
 */
export function pickRamp<T extends Rated>(pool: T[], target: number, n: number, opts: { below?: number; above?: number; spread?: number } = {}): T[] {
  const below = opts.below ?? 150;
  const above = opts.above ?? 200;
  const spread = opts.spread ?? 6;
  const left = [...pool];
  const out: T[] = [];
  for (let i = 0; i < n && left.length; i++) {
    const t = n === 1 ? target : target - below + ((below + above) * i) / (n - 1);
    left.sort((a, b) => Math.abs(a.rating - t) - Math.abs(b.rating - t));
    const k = Math.floor(Math.random() * Math.min(spread, left.length));
    out.push(left.splice(k, 1)[0]);
  }
  return out;
}

/** Oznaka težine za prikaz (1–5) iz kalibrirane vrijednosti. */
export function band(rating: number) {
  return rating < 850 ? 1 : rating < 1000 ? 2 : rating < 1150 ? 3 : rating < 1300 ? 4 : 5;
}

/** Koja razina vrijedi za koju igru (igre s pitanjima dijele razinu „kviz”). */
export const domainOf = (game: string): Domain =>
  (['visanize', 'redoslijed', 'uljez', 'veze', 'bingo', 'lanac'] as const).includes(game as never) ? (game as Domain) : 'quiz';

/** Donja granica težine sadržaja igara (iskusna publika). 1100 = tipičan iskusni kvizaš. */
export const FLOOR = 900;

/** Makni sadržaj ispod granice; ako bi ostalo manje od `min`, vrati najteže od lakših do `min`. */
export function applyFloor<T extends { rating: number }>(all: T[], min: number, floor = FLOOR): T[] {
  const hard = all.filter((i) => i.rating >= floor);
  if (hard.length >= min) return hard;
  const easy = all.filter((i) => i.rating < floor).sort((a, b) => b.rating - a.rating);
  return [...hard, ...easy.slice(0, min - hard.length)];
}
