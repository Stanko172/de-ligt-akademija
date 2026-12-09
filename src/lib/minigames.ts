import 'server-only';
import { localDay } from './league';
import { finishRun, getRun, type Run } from './solo';
import { GRACE_MS } from './grade';
import { createAdminClient } from './supabase/admin';
import { normalize } from './answers';
import { applyFloor, BASE_SKILL, itemPrior, pickRamp, rate } from './skill';
import { BINGO_CATS, BINGO_CELLS, BINGO_DECK, BINGO_MS, BINGO_V2, bingoTags, bingoV2 } from './bingo';

/**
 * Igre bez AI-ja tijekom igranja: Viša ili niža, Redoslijed, Uljez, Veze.
 * Sadržaj je u tablici game_items; točnost se provjerava odmah na serveru.
 */
export type MiniGame = 'visanize' | 'redoslijed' | 'uljez' | 'veze' | 'bingo' | 'lanac';

const db = () => createAdminClient();

export const HOL_MS = 15000;
export const ORDER_MS = 45000;
export const ODD_MS = 15000;
export const ORDER_ROUNDS = 5;
export const ORDER_SIZE = 4;
export const ODD_ROUNDS = 10;
export const VEZE_MAX_MISTAKES = 4;

export const HOL_CATS: Record<string, { title: string; unit: string; more: string; less: string }> = {
  lp: { title: 'Naslovi prvaka Europe', unit: 'naslova LP', more: 'Više', less: 'Manje' },
  zlatna: { title: 'Zlatne lopte', unit: 'Zlatnih lopti', more: 'Više', less: 'Manje' },
  sp: { title: 'Naslovi prvaka svijeta', unit: 'naslova SP', more: 'Više', less: 'Manje' },
  osnovan: { title: 'Godina osnutka kluba', unit: 'osnovan', more: 'Kasnije', less: 'Ranije' },
};

type Item = { id: number; payload: Record<string, unknown>; difficulty?: number; rating: number };

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/**
 * Donja granica težine (skill.ts FLOOR): publika su iskusni kvizaši, pa igre ne biraju sadržaj ispod nje.
 * Dok teškog sadržaja nema dovoljno, vrate se najteži od lakših do minimuma po igri – igra se nikad ne pokvari,
 * a kako stiže novi teški sadržaj, lagani sam nestaje iz igre (ostaje u bazi).
 */
const FLOOR_MIN: Partial<Record<MiniGame, number>> = { redoslijed: 40, uljez: 25, veze: 8, bingo: 150, lanac: 10 };

async function items(game: MiniGame): Promise<Item[]> {
  const { data } = await db().from('game_items').select('id,payload,difficulty,rating').eq('game', game).eq('status', 'active').order('id');
  const all = (data ?? []).map((r) => ({ ...r, rating: (r.rating as number | null) ?? itemPrior(r.difficulty as number) })) as Item[];
  const min = FLOOR_MIN[game];
  // Viša ili niža nema težinu po zapisu (težina = razlika brojeva) – bez granice
  return min ? applyFloor(all, min) : all;
}

async function itemsById(ids: number[]): Promise<Map<number, Record<string, unknown>>> {
  const { data } = await db().from('game_items').select('id,payload').in('id', ids);
  return new Map((data ?? []).map((r) => [r.id as number, r.payload as Record<string, unknown>]));
}

export async function pickMiniContent(game: MiniGame, forDuel = false, level = BASE_SKILL): Promise<number[]> {
  if (game === 'lanac') return chainPuzzles(await items('lanac'), level);
  const all = await items(game);
  if (game === 'visanize') {
    // jedna kategorija po igri (samo one s dovoljno pojmova)
    const counts = new Map<string, number>();
    for (const i of all) counts.set(i.payload.cat as string, (counts.get(i.payload.cat as string) ?? 0) + 1);
    const cats = [...counts.entries()].filter(([, n]) => n >= 8).map(([c]) => c);
    if (!cats.length) return [];
    const cat = cats[Math.floor(Math.random() * cats.length)];
    // niz u kojem su parovi sve bliži (teži): rampa težine para od (razina − 250) do (razina + 300)
    const pool = shuffle(all.filter((i) => i.payload.cat === cat));
    const seq: Item[] = [pool.shift()!];
    const n = pool.length;
    for (let k = 0; pool.length; k++) {
      const t = level - 250 + (550 * k) / Math.max(1, n - 1);
      const prev = seq[seq.length - 1].payload.value as number;
      const scored = pool.map((it, idx) => ({ idx, d: Math.abs(pairRating(prev, it.payload.value as number, cat) - t) + (it.payload.value === prev ? 400 : 0) }));
      scored.sort((a, b) => a.d - b.d);
      const pickIdx = scored[Math.floor(Math.random() * Math.min(3, scored.length))].idx;
      seq.push(pool.splice(pickIdx, 1)[0]);
    }
    return seq.map((i) => i.id).slice(0, 40);
  }
  if (game === 'redoslijed') {
    // Težina runde = koliko su događaji blizu u vremenu (i koliko su poznati).
    // Za svaku rundu: cilj raste od (razina − 150) prema (razina + 150); viši cilj = uži raspon godina.
    const used = new Set<number>();
    const rounds: Item[][] = [];
    for (let r = 0; r < ORDER_ROUNDS; r++) {
      const t = level - 150 + (300 * r) / (ORDER_ROUNDS - 1);
      let span = Math.max(4, Math.round(45 - (t - 800) / 12));
      const free = shuffle(all.filter((i) => !used.has(i.id)));
      let round: Item[] = [];
      for (let attempt = 0; attempt < 6 && round.length < ORDER_SIZE; attempt++, span = Math.round(span * 1.6)) {
        for (const anchor of free.slice(0, 12)) {
          const y0 = anchor.payload.year as number;
          const near = free
            .filter((i) => i !== anchor && Math.abs((i.payload.year as number) - y0) <= span / 2)
            .sort((a, b) => Math.abs(a.rating - t) - Math.abs(b.rating - t));
          const pick: Item[] = [anchor];
          for (const it of near) {
            if (pick.length === ORDER_SIZE) break;
            if (!pick.some((x) => x.payload.year === it.payload.year)) pick.push(it);
          }
          if (pick.length === ORDER_SIZE) { round = pick; break; }
        }
      }
      if (round.length < ORDER_SIZE) break;
      round.forEach((i) => used.add(i.id));
      rounds.push(round);
    }
    return rounds.flat().map((i) => i.id);
  }
  if (game === 'uljez') return pickRamp(all, level, ODD_ROUNDS, { below: 200, above: 200 }).map((i) => i.id);
  if (game === 'bingo') return bingoBoard(all, level);
  // veze: ista slagalica za sve taj dan; dvoboj dobiva neku drugu (da je nitko nije već riješio danas)
  if (!all.length) return [];
  const today = await vezeDay(all);
  if (!forDuel || all.length < 2) return [today];
  return pickRamp(all.filter((i) => i.id !== today), level, 1, { spread: 4 }).map((i) => i.id);
}

/**
 * Slagalica dana se zapiše prvi put kad je netko zatraži, pa ostaje ista cijeli dan
 * i kad se dodaju nove. Bira se ona koja se najduže nije igrala kao slagalica dana.
 */
async function vezeDay(all: Item[]): Promise<number> {
  const key = `veze:${localDay()}`;
  const read = async () => (await db().from('app_secrets').select('value').eq('key', key).maybeSingle()).data?.value as string | undefined;
  const have = await read();
  if (have && all.some((i) => i.id === Number(have))) return Number(have);
  const { data: past } = await db().from('app_secrets').select('key,value').like('key', 'veze:%').order('key', { ascending: false }).limit(400);
  const lastUsed = new Map<number, string>();
  for (const p of past ?? []) if (!lastUsed.has(Number(p.value))) lastUsed.set(Number(p.value), p.key as string);
  // slagalica dana je za sve ista: neka bude oko razine tipičnog igrača (malo teže), od onih koje se još nisu igrale
  const fresh = all.filter((i) => !lastUsed.has(i.id)).sort((a, b) => Math.abs(a.rating - (BASE_SKILL + 50)) - Math.abs(b.rating - (BASE_SKILL + 50)));
  const pick = fresh.length ? fresh[Math.floor(Math.random() * Math.min(3, fresh.length))] : [...all].sort((a, b) => (lastUsed.get(a.id) ?? '').localeCompare(lastUsed.get(b.id) ?? ''))[0];
  await db().from('app_secrets').upsert({ key, value: String(pick.id) }, { onConflict: 'key', ignoreDuplicates: true });
  return Number((await read()) ?? pick.id);
}

/** Puzzle "Veze" za danas (za prikaz na Kvizu). */
export async function vezeToday() {
  const ids = await pickMiniContent('veze');
  return ids[0] ?? null;
}

async function runFor(userId: string, runId: number, game: MiniGame) {
  const run = await getRun(runId, userId);
  return run && run.game === game ? run : null;
}

function remaining(run: Run, limit: number) {
  return run.q_started_at ? Math.max(0, limit - (Date.now() - new Date(run.q_started_at).getTime())) : limit;
}

async function startClock(run: Run) {
  if (run.q_started_at || run.finished_at) return run;
  const now = new Date().toISOString();
  await db().from('solo_runs').update({ q_started_at: now }).eq('id', run.id).is('q_started_at', null);
  return { ...run, q_started_at: now };
}

async function finish(run: Run, score: number, patch: Record<string, unknown>) {
  const { data } = await db().from('solo_runs').update({ ...patch, score, q_started_at: null, finished_at: new Date().toISOString() }).eq('id', run.id).is('finished_at', null).select('id');
  if (!data?.length) return false;
  return finishRun(run, score);
}

// ───────────────────────── Viša ili niža ─────────────────────────

/** Težina para: što su brojevi bliži, to teže (jednaki se priznaju, pa su laki). */
export function pairRating(a: number, b: number, cat?: string) {
  if (a === b) return 800;
  const years = cat === 'osnovan' || (a > 1800 && a < 2100 && b > 1800 && b < 2100);
  const c = years ? 1 - Math.min(1, Math.abs(a - b) / 40) : 1 - Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1);
  return 800 + 550 * Math.max(0, Math.min(1, c));
}

export async function holView(userId: string, runId: number) {
  let run = await runFor(userId, runId, 'visanize');
  if (!run) return null;
  const map = await itemsById(run.question_ids);
  const i = run.current_index; // a = i, b = i+1
  const a = map.get(run.question_ids[i]);
  const b = map.get(run.question_ids[i + 1]);
  const cat = (a?.cat as string) ?? 'lp';
  const meta = HOL_CATS[cat] ?? { title: (a?.title as string) ?? cat, unit: (a?.unit as string) ?? '', more: (a?.more as string) ?? 'Više', less: (a?.less as string) ?? 'Manje' };
  const history = (run.answers as unknown as { a: string; b: string; av: number; bv: number; ok: boolean; late?: boolean }[]) ?? [];
  if (run.finished_at || !a || !b) return { done: true as const, score: run.score, cat, meta, history, duelId: run.duel_id };
  if (!run.q_started_at) run = await startClock(run);
  return {
    done: false as const,
    index: i,
    cat,
    meta,
    a: { label: a.label as string, value: a.value as number },
    b: { label: b.label as string },
    score: run.score,
    remainingMs: remaining(run, HOL_MS),
    limitMs: HOL_MS,
    duelId: run.duel_id,
  };
}

export async function holGuess(userId: string, runId: number, index: number, guess: 'vise' | 'manje' | 'isteklo') {
  const run = await runFor(userId, runId, 'visanize');
  if (!run || run.finished_at || run.current_index !== index || !run.q_started_at) return holView(userId, runId);
  const map = await itemsById(run.question_ids);
  const a = map.get(run.question_ids[index])!;
  const b = map.get(run.question_ids[index + 1])!;
  const av = a.value as number;
  const bv = b.value as number;
  const late = Date.now() - new Date(run.q_started_at).getTime() > HOL_MS + GRACE_MS;
  const ok = !late && guess !== 'isteklo' && (bv === av || (guess === 'vise' ? bv > av : bv < av));
  const answers = [...(run.answers as unknown[]), { a: a.label, b: b.label, av, bv, ok, late: late || guess === 'isteklo' }];
  await rate(userId, 'visanize', 'g', null, ok ? 1 : 0, pairRating(av, bv, a.cat as string));
  const score = run.score + (ok ? 1 : 0);
  const last = index + 2 >= run.question_ids.length;
  if (!ok || last) {
    const record = await finish(run, score, { answers, current_index: index + 1 });
    return { ok, late, bv, score, finished: true, record };
  }
  await db().from('solo_runs').update({ answers, score, current_index: index + 1, q_started_at: null }).eq('id', runId).eq('current_index', index);
  return { ok, late, bv, score, finished: false, record: false };
}

// ───────────────────────── Redoslijed ─────────────────────────

export async function orderView(userId: string, runId: number) {
  let run = await runFor(userId, runId, 'redoslijed');
  if (!run) return null;
  const map = await itemsById(run.question_ids);
  const rounds = Math.floor(run.question_ids.length / ORDER_SIZE);
  const history = (run.answers as unknown as { points: number; items: { label: string; year: number }[] }[]) ?? [];
  if (run.finished_at || run.current_index >= rounds) return { done: true as const, score: run.score, max: rounds * ORDER_SIZE, history, duelId: run.duel_id };
  if (!run.q_started_at) run = await startClock(run);
  const ids = run.question_ids.slice(run.current_index * ORDER_SIZE, run.current_index * ORDER_SIZE + ORDER_SIZE);
  // prikazni redoslijed ne smije otkrivati rješenje: poredaj po id-u (nevezano uz godinu)
  const shown = [...ids].sort((x, y) => ((x * 7919) % 101) - ((y * 7919) % 101)).map((id) => ({ id, label: map.get(id)?.label as string }));
  return { done: false as const, round: run.current_index, rounds, items: shown, score: run.score, max: rounds * ORDER_SIZE, remainingMs: remaining(run, ORDER_MS), limitMs: ORDER_MS, duelId: run.duel_id };
}

export async function orderSubmit(userId: string, runId: number, round: number, order: number[]) {
  const run = await runFor(userId, runId, 'redoslijed');
  if (!run || run.finished_at || run.current_index !== round || !run.q_started_at) return null;
  const map = await itemsById(run.question_ids);
  const ids = run.question_ids.slice(round * ORDER_SIZE, round * ORDER_SIZE + ORDER_SIZE);
  const late = Date.now() - new Date(run.q_started_at).getTime() > ORDER_MS + GRACE_MS;
  const correct = [...ids].sort((x, y) => (map.get(x)!.year as number) - (map.get(y)!.year as number));
  const clean = order.filter((id) => ids.includes(id)).slice(0, ORDER_SIZE);
  const points = late || clean.length !== ORDER_SIZE ? 0 : clean.filter((id, i) => id === correct[i]).length;
  await Promise.all(ids.map((id) => rate(userId, 'redoslijed', 'g', id, !late && clean.indexOf(id) === correct.indexOf(id) ? 1 : 0)));
  const solution = correct.map((id) => ({ id, label: map.get(id)!.label as string, year: map.get(id)!.year as number }));
  const answers = [...(run.answers as unknown[]), { points, items: solution }];
  const score = run.score + points;
  const rounds = Math.floor(run.question_ids.length / ORDER_SIZE);
  const finished = round + 1 >= rounds;
  if (finished) {
    const record = await finish(run, score, { answers, current_index: round + 1 });
    return { points, late, solution, mine: clean, score, finished, record };
  }
  await db().from('solo_runs').update({ answers, score, current_index: round + 1, q_started_at: null }).eq('id', runId).eq('current_index', round);
  return { points, late, solution, mine: clean, score, finished, record: false };
}

// ───────────────────────── Uljez ─────────────────────────

/** Stalna (po igri i rundi) permutacija ponuđenih odgovora, da uljez nije uvijek na istom mjestu. */
function oddPerm(runId: number, index: number, n: number) {
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => hash(`${runId}:${index}:${a}`) - hash(`${runId}:${index}:${b}`));
}

export async function oddView(userId: string, runId: number) {
  let run = await runFor(userId, runId, 'uljez');
  if (!run) return null;
  const map = await itemsById(run.question_ids);
  const total = run.question_ids.length;
  if (run.finished_at || run.current_index >= total) return { done: true as const, score: run.score, total, duelId: run.duel_id };
  if (!run.q_started_at) run = await startClock(run);
  const it = map.get(run.question_ids[run.current_index])!;
  const perm = oddPerm(run.id, run.current_index, (it.options as string[]).length);
  return { done: false as const, index: run.current_index, total, options: perm.map((i) => (it.options as string[])[i]), score: run.score, remainingMs: remaining(run, ODD_MS), limitMs: ODD_MS, duelId: run.duel_id };
}

export async function oddPick(userId: string, runId: number, index: number, pick: number) {
  const run = await runFor(userId, runId, 'uljez');
  if (!run || run.finished_at || run.current_index !== index || !run.q_started_at) return null;
  const map = await itemsById(run.question_ids);
  const it = map.get(run.question_ids[index])!;
  const late = pick < 0 || Date.now() - new Date(run.q_started_at).getTime() > ODD_MS + GRACE_MS;
  // prikazni redoslijed je izmiješan po igri – vrati odabir na izvorni indeks
  const perm = oddPerm(run.id, index, (it.options as string[]).length);
  const shownOdd = perm.indexOf(it.odd as number);
  const ok = !late && pick === shownOdd;
  await rate(userId, 'uljez', 'g', run.question_ids[index], ok ? 1 : 0);
  const answers = [...(run.answers as unknown[]), { ok, pick }];
  const score = run.score + (ok ? 1 : 0);
  const finished = index + 1 >= run.question_ids.length;
  if (finished) {
    const record = await finish(run, score, { answers, current_index: index + 1 });
    return { ok, late, odd: shownOdd, why: it.why as string, score, finished, record };
  }
  await db().from('solo_runs').update({ answers, score, current_index: index + 1, q_started_at: null }).eq('id', runId).eq('current_index', index);
  return { ok, late, odd: shownOdd, why: it.why as string, score, finished, record: false };
}

// ───────────────────────── Veze ─────────────────────────

type VezeState = { solved?: number[]; mistakes?: number; tries?: string[][] };
type Group = { name: string; items: string[] };

function vezeScore(solved: number, mistakes: number) {
  return Math.max(0, solved * 100 - mistakes * 20);
}

export async function vezeView(userId: string, runId: number) {
  let run = await runFor(userId, runId, 'veze');
  if (!run) return null;
  const map = await itemsById(run.question_ids);
  const groups = (map.get(run.question_ids[0])?.groups ?? []) as Group[];
  const st = run.state as VezeState;
  const solved = st.solved ?? [];
  const mistakes = st.mistakes ?? 0;
  const done = !!run.finished_at;
  if (!run.q_started_at && !done) run = await startClock(run);
  // svi pojmovi izmiješani istim redom za ovu igru (po id-u igre)
  const rest = groups.flatMap((g, gi) => (solved.includes(gi) ? [] : g.items));
  const seed = run.id;
  const shuffled = [...rest].sort((a, b) => hash(`${seed}:${a}`) - hash(`${seed}:${b}`));
  return {
    done,
    solved: solved.map((gi) => groups[gi]),
    unsolved: done ? groups.filter((_, gi) => !solved.includes(gi)) : [],
    items: done ? [] : shuffled,
    mistakes,
    maxMistakes: VEZE_MAX_MISTAKES,
    score: run.score,
    ms: (run.state as { ms?: number }).ms ?? null,
    duelId: run.duel_id,
  };
}

function hash(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export async function vezeTry(userId: string, runId: number, picks: string[]) {
  const run = await runFor(userId, runId, 'veze');
  if (!run || run.finished_at || picks.length !== 4) return null;
  const map = await itemsById(run.question_ids);
  const groups = (map.get(run.question_ids[0])?.groups ?? []) as Group[];
  const st = run.state as VezeState;
  const solved = [...(st.solved ?? [])];
  let mistakes = st.mistakes ?? 0;
  const tries = [...(st.tries ?? [])];
  const key = [...picks].sort().join('|');
  if (tries.some((t) => [...t].sort().join('|') === key)) return { ...(await vezeView(userId, runId)), already: true };
  tries.push(picks);
  const gi = groups.findIndex((g, i) => !solved.includes(i) && picks.every((p) => g.items.includes(p)));
  let oneAway = false;
  if (gi >= 0) solved.push(gi);
  else {
    mistakes += 1;
    oneAway = groups.some((g, i) => !solved.includes(i) && picks.filter((p) => g.items.includes(p)).length === 3);
  }
  const finished = solved.length === groups.length || mistakes >= VEZE_MAX_MISTAKES;
  const score = vezeScore(solved.length, mistakes);
  const ms = run.q_started_at ? Date.now() - new Date(run.q_started_at).getTime() : null;
  const state = { solved, mistakes, tries, ms: finished ? ms : undefined };
  if (finished) {
    await rate(userId, 'veze', 'g', run.question_ids[0], score / 400);
    const record = await finish(run, score, { state, answers: tries.map((t) => ({ t })) });
    const v = await vezeView(userId, runId);
    return { ...v, hit: gi >= 0, oneAway, record };
  }
  await db().from('solo_runs').update({ state, score }).eq('id', runId).is('finished_at', null);
  const v = await vezeView(userId, runId);
  return { ...v, hit: gi >= 0, oneAway, record: false };
}

/** Status današnje slagalice „Veze” za igrača (za karticu na Kvizu). */
export async function vezeDaily(userId: string) {
  const id = await vezeToday();
  if (!id) return null;
  const since = new Date(Date.now() - 20 * 3600000).toISOString();
  const { data } = await db().from('solo_runs').select('id,score,finished_at,state').eq('user_id', userId).eq('game', 'veze').is('duel_id', null).gte('started_at', since).contains('question_ids', [id]).limit(1).maybeSingle();
  const st = (data?.state ?? {}) as { solved?: number[]; mistakes?: number };
  return { runId: data?.id as number | undefined, done: !!data?.finished_at, score: data?.score ?? 0, solved: st.solved?.length ?? 0, mistakes: st.mistakes ?? 0 };
}

// ───────────────────────── Bingo ─────────────────────────
// question_ids = [-(indeks kategorije + 1) × 16, …id-jevi igrača u špilu]

const tagsOf = (p: Record<string, unknown> | undefined) => bingoTags(p);

function bingoBoard(everyone: Item[], level = BASE_SKILL): number[] {
  // proširene kategorije (više klubova, lige) samo kad je dovoljno igrača s dopunjenim podacima – i tada samo s njima,
  // inače bi igrač kojem fali podatak bio „kriv” na polju gdje zapravo pripada
  everyone = everyone.filter((it) => tagsOf(it.payload).some((t) => t.startsWith('nat:')));
  const v2 = everyone.filter((it) => bingoV2(it.payload));
  const useV2 = v2.length >= 80;
  const all = useV2 ? v2 : everyone;
  const fits = (it: Item, ci: number) => tagsOf(it.payload).includes(BINGO_CATS[ci].key);
  const ok = BINGO_CATS.map((c, ci) => (useV2 || !BINGO_V2.has(c.key)) && all.filter((it) => fits(it, ci)).length >= 4);
  const pick = (group: string, n: number) => shuffle(BINGO_CATS.map((c, i) => ({ c, i })).filter((x) => x.c.group === group && ok[x.i])).slice(0, n).map((x) => x.i);
  // znalci dobivaju više „teških” kategorija (lige, manji klubovi) umjesto trofeja
  const plan: [string, number][] = useV2 ? (level >= BASE_SKILL ? [['club', 6], ['nat', 3], ['trophy', 2], ['league', 3], ['pos', 2]] : [['club', 6], ['nat', 4], ['trophy', 3], ['league', 1], ['pos', 2]]) : [['club', 6], ['nat', 4], ['trophy', 4], ['pos', 2]];
  for (let attempt = 0; attempt < 40; attempt++) {
    const cells = shuffle(plan.flatMap(([g, n]) => pick(g, n)));
    if (cells.length !== BINGO_CELLS) continue;
    // svako polje mora imati svog igrača u špilu (sparivanje, Kuhn)
    const owner = new Map<number, number>(); // id igrača → polje
    // igrači oko razine imaju prednost (poznatiji za početnike, manje poznati za znalce), uz malo nasumičnosti
    const order = [...all].map((it) => ({ it, k: Math.abs(it.rating - level) + Math.random() * 250 })).sort((a, b) => a.k - b.k).map((x) => x.it);
    const tryCell = (ci: number, seen: Set<number>): boolean => {
      for (const it of order) {
        if (!fits(it, cells[ci]) || seen.has(it.id)) continue;
        seen.add(it.id);
        const cur = owner.get(it.id);
        if (cur === undefined || tryCell(cur, seen)) { owner.set(it.id, ci); return true; }
      }
      return false;
    };
    if (!cells.every((_, ci) => tryCell(ci, new Set()))) continue;
    const must = [...owner.keys()];
    const extra = order.filter((it) => !owner.has(it.id)).slice(0, BINGO_DECK - must.length).map((it) => it.id);
    return [...cells.map((ci) => -(ci + 1)), ...shuffle([...must, ...extra])];
  }
  return [];
}

type BingoState = { cells?: Record<string, string>; wild?: boolean; misses?: number; last?: { name: string; ok: boolean; cell?: number; fits: string[] } };

function splitBingo(ids: number[]) {
  return { cells: ids.filter((x) => x < 0).map((x) => -x - 1), deck: ids.filter((x) => x > 0) };
}

function bingoScore(filled: number, left: number) {
  return filled + (filled === BINGO_CELLS ? left : 0);
}

export async function bingoView(userId: string, runId: number) {
  let run = await runFor(userId, runId, 'bingo');
  if (!run) return null;
  const { cells, deck } = splitBingo(run.question_ids);
  const st = run.state as BingoState;
  const filled = st.cells ?? {};
  const pos = run.current_index;
  const done = !!run.finished_at || pos >= deck.length || Object.keys(filled).length >= BINGO_CELLS;
  const map = await itemsById(done ? [] : [deck[pos]]);
  if (!done && !run.q_started_at) run = await startClock(run);
  return {
    done,
    board: cells.map((ci, i) => ({ label: BINGO_CATS[ci]?.label ?? '?', group: BINGO_CATS[ci]?.group ?? 'club', name: filled[i] ?? null })),
    player: done ? null : ((map.get(deck[pos])?.name as string) ?? '?'),
    pos,
    deck: deck.length,
    wild: !!st.wild,
    misses: st.misses ?? 0,
    last: st.last ?? null,
    score: run.score,
    remainingMs: done ? 0 : remaining(run, BINGO_MS),
    limitMs: BINGO_MS,
    duelId: run.duel_id,
  };
}

/** cell ≥ 0: stavi igrača u polje · -1: preskoči · -2: džoker (sva otvorena polja u koja paše) */
export async function bingoMove(userId: string, runId: number, pos: number, cell: number) {
  const run = await runFor(userId, runId, 'bingo');
  if (!run || run.finished_at || run.current_index !== pos || !run.q_started_at) return bingoView(userId, runId);
  const { cells, deck } = splitBingo(run.question_ids);
  const st = run.state as BingoState;
  const filled = { ...(st.cells ?? {}) };
  const map = await itemsById([deck[pos]]);
  const p = map.get(deck[pos]);
  const name = (p?.name as string) ?? '?';
  const tags = tagsOf(p);
  const late = Date.now() - new Date(run.q_started_at).getTime() > BINGO_MS + GRACE_MS;
  const open = cells.map((ci, i) => ({ ci, i })).filter((x) => filled[x.i] === undefined);
  const fitsOpen = open.filter((x) => tags.includes(BINGO_CATS[x.ci].key));
  let wild = !!st.wild;
  let misses = st.misses ?? 0;
  let last: BingoState['last'];
  if (late || cell === -1) {
    last = { name, ok: false, fits: fitsOpen.map((x) => BINGO_CATS[x.ci].label) };
  } else if (cell === -2 && !wild) {
    wild = true;
    for (const x of fitsOpen) filled[x.i] = name;
    last = { name, ok: fitsOpen.length > 0, fits: fitsOpen.map((x) => BINGO_CATS[x.ci].label) };
  } else if (cell >= 0 && cell < cells.length && filled[cell] === undefined) {
    const ok = tags.includes(BINGO_CATS[cells[cell]].key);
    if (ok) filled[cell] = name;
    else misses += 1;
    last = { name, ok, cell, fits: fitsOpen.map((x) => BINGO_CATS[x.ci].label) };
  } else {
    return bingoView(userId, runId);
  }
  const next = pos + 1;
  const count = Object.keys(filled).length;
  const score = bingoScore(count, deck.length - next);
  const state = { cells: filled, wild, misses, last };
  if (count >= BINGO_CELLS || next >= deck.length) {
    // težina ploče = prosjek igrača u špilu (poznatiji = lakše)
    const { data: dr } = await db().from('game_items').select('rating,difficulty').in('id', deck);
    const avg = (dr ?? []).reduce((a, r) => a + (r.rating ?? itemPrior(r.difficulty)), 0) / Math.max(1, dr?.length ?? 1);
    await rate(userId, 'bingo', 'g', null, count / BINGO_CELLS, avg);
    const record = await finish(run, score, { state, current_index: next });
    return { ...(await bingoView(userId, runId))!, record };
  }
  await db().from('solo_runs').update({ state, score, current_index: next, q_started_at: null }).eq('id', runId).eq('current_index', pos);
  return { ...(await bingoView(userId, runId))!, record: false };
}

// ───────────────────────── Lanac ─────────────────────────
// Poveži dva igrača preko suigrača (isti klub ili reprezentacija u isto vrijeme).
// Slagalice (start, cilj, primjer puta) su u game_items; svaku poveznicu provjerava AI i pamti presudu.

export const CHAIN_ROUNDS = 3;
export const CHAIN_MS = 120000;
export const CHAIN_MAX = 5;
export const CHAIN_TRIES = 10;
export const CHAIN_PER_DAY = 10;

type Puzzle = { start: string; target: string; path: string[] };
type ChainStep = { name: string; via: string };
type ChainState = { chain?: ChainStep[]; tries?: number; results?: { points: number; path: string[]; best: string[] }[] };

function chainPuzzles(all: Item[], level: number): number[] {
  return pickRamp(all, level, CHAIN_ROUNDS, { below: 150, above: 200, spread: 4 }).map((i) => i.id);
}

/** Koliko je partija Lanca igrač danas počeo (AI provjere koštaju, pa je dnevni limit). */
export async function chainGamesToday(userId: string) {
  const since = new Date(`${localDay()}T00:00:00+01:00`).toISOString();
  const { count } = await db().from('solo_runs').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('game', 'lanac').gte('started_at', since);
  return count ?? 0;
}

const nkey = (s: string) => normalize(s).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const pairKey = (a: string, b: string) => (a < b ? [a, b] : [b, a]) as [string, string];

type Verdict = { ok: boolean; sure: boolean; via: string };

async function cachedLink(a: string, b: string): Promise<Verdict | null> {
  const [x, y] = pairKey(nkey(a), nkey(b));
  const { data } = await db().from('chain_links').select('ok,sure,via').eq('a_key', x).eq('b_key', y).maybeSingle();
  return data ? { ok: data.ok, sure: data.sure, via: data.via ?? '' } : null;
}

async function saveLink(a: string, b: string, v: Verdict) {
  const [x, y] = pairKey(nkey(a), nkey(b));
  const [an, bn] = nkey(a) === x ? [a, b] : [b, a];
  await db().from('chain_links').upsert({ a_key: x, b_key: y, a_name: an, b_name: bn, ok: v.ok, sure: v.sure, via: v.via || null }, { onConflict: 'a_key,b_key' });
}

const LINK = { type: 'object', additionalProperties: false, required: ['ok', 'sure', 'via'], properties: { ok: { type: 'boolean' }, sure: { type: 'boolean' }, via: { type: 'string' } } };

/**
 * Tko je upisani igrač i je li bio suigrač zadnjem u lancu (i cilju). Prvo memorija, AI samo za ono što ne znamo.
 */
async function judgeChain(typed: string, last: string, target: string): Promise<{ name: string | null; last: Verdict; target: Verdict }> {
  const tk = nkey(typed);
  let name = tk === nkey(target) ? target : tk === nkey(last) ? last : null;
  if (!name) {
    const { data } = await db().from('chain_names').select('name').eq('typed_key', tk).maybeSingle();
    name = data?.name ?? null;
  }
  const toLast = name ? await cachedLink(name, last) : null;
  let toTarget = name ? (nkey(name) === nkey(target) ? { ok: true, sure: true, via: '' } : await cachedLink(name, target)) : null;
  if (name && toLast && toTarget) return { name, last: toLast, target: toTarget };

  // 1) Wikipedija: tko je igrač i jesu li bili u istom klubu/reprezentaciji u isto vrijeme (bez AI-ja)
  try {
    const { cachedProfile, teammates } = await import('./player-facts');
    const [tp, lp, gp] = await Promise.all([cachedProfile(typed), cachedProfile(last), cachedProfile(target)]);
    if (tp) {
      const wname = tp.title.replace(/\s*\(.*\)$/, '');
      const sameAsTarget = gp && tp.title === gp.title;
      const sameAsLast = lp && tp.title === lp.title;
      const vl = lp ? teammates(tp, lp) : null;
      const vt = sameAsTarget ? { ok: true, via: '' } : gp ? teammates(tp, gp) : null;
      if (!sameAsLast && vl && vt) {
        await db().from('chain_names').upsert({ typed_key: tk, name: sameAsTarget ? target : wname, name_key: nkey(sameAsTarget ? target : wname) }, { onConflict: 'typed_key' });
        const lv = { ok: vl.ok, sure: true, via: vl.via.slice(0, 60) };
        const tv = { ok: vt.ok, sure: true, via: vt.via.slice(0, 60) };
        const nm = sameAsTarget ? target : wname;
        await saveLink(nm, last, lv);
        if (!sameAsTarget) await saveLink(nm, target, tv);
        return { name: nm, last: lv, target: tv };
      }
      // Wikipedija zna igrača, ali ne može presuditi (npr. isti klub, granična godina) – AI ispod
      if (!name) name = sameAsTarget ? target : wname;
      if (vt && !toTarget) toTarget = { ok: vt.ok, sure: true, via: vt.via.slice(0, 60) };
    }
  } catch (e) {
    console.error('lanac/wikipedija', e);
  }

  const { askJson, MODELS } = await import('./ai');
  const r = await askJson<{ found: boolean; name: string; last: Verdict; target: Verdict }>({
    model: MODELS.extract,
    maxTokens: 600,
    schema: { type: 'object', additionalProperties: false, required: ['found', 'name', 'last', 'target'], properties: { found: { type: 'boolean' }, name: { type: 'string' }, last: LINK, target: LINK } },
    system: `Ti si sudac nogometne igre „Lanac”. Igrači povezuju dva nogometaša preko suigrača.
SUIGRAČI = bili su istovremeno u seniorskoj momčadi istog kluba ILI iste seniorske reprezentacije (barem jedna zajednička sezona / isto razdoblje). Mlade selekcije se ne računaju. Trener nije suigrač.
1) Odredi kojeg je nogometaša igrač mislio (dopusti tipfelere, samo prezime, nadimke). Ako je prezime dvosmisleno, uzmi najpoznatijeg koji ima smisla u nogometu. Ako to nije stvaran nogometaš: found=false.
2) Za par (upisani, ZADNJI) i par (upisani, CILJ) reci jesu li bili suigrači. "via" = gdje i kada, kratko (npr. "Juventus 2012–15" ili "Hrvatska 2006–08"); prazno ako nisu.
Budi strog i točan. Ako nisi siguran: sure=false (i ok=false). Ne izmišljaj.`,
    content: `Upisano: ${typed}\nZADNJI u lancu: ${last}\nCILJ: ${target}\n\nname = puno ime upisanog igrača kako se piše kod nas.`,
  });
  if (!r.found || !r.name.trim()) return { name: null, last: { ok: false, sure: true, via: '' }, target: { ok: false, sure: true, via: '' } };
  name = r.name.trim().slice(0, 60);
  await db().from('chain_names').upsert({ typed_key: tk, name, name_key: nkey(name) }, { onConflict: 'typed_key' });
  const lastV = { ok: r.last.ok && r.last.sure, sure: r.last.sure, via: r.last.via.slice(0, 60) };
  const targetV = nkey(name) === nkey(target) ? { ok: true, sure: true, via: '' } : { ok: r.target.ok && r.target.sure, sure: r.target.sure, via: r.target.via.slice(0, 60) };
  // pamti samo sigurne presude (nesigurne se sljedeći put opet provjere)
  if (!toLast && r.last.sure) await saveLink(name, last, lastV);
  if (!toTarget && r.target.sure && nkey(name) !== nkey(target)) await saveLink(name, target, targetV);
  return { name, last: toLast ?? lastV, target: toTarget ?? targetV };
}

async function puzzle(id: number): Promise<Puzzle | null> {
  const m = await itemsById([id]);
  const p = m.get(id);
  return p ? { start: p.start as string, target: p.target as string, path: (p.path as string[]) ?? [] } : null;
}

export async function chainView(userId: string, runId: number, clock = true) {
  let run = await runFor(userId, runId, 'lanac');
  if (!run) return null;
  const st = run.state as ChainState;
  const rounds = Math.min(CHAIN_ROUNDS, run.question_ids.length);
  const results = st.results ?? [];
  const done = !!run.finished_at || run.current_index >= rounds;
  if (done) return { done: true as const, score: run.score, rounds, results, duelId: run.duel_id };
  const pz = await puzzle(run.question_ids[run.current_index]);
  if (!pz) return { done: true as const, score: run.score, rounds, results, duelId: run.duel_id };
  if (!run.q_started_at && clock) run = await startClock(run);
  const chain = st.chain?.length ? st.chain : [{ name: pz.start, via: '' }];
  return {
    done: false as const,
    round: run.current_index,
    rounds,
    start: pz.start,
    target: { name: pz.target },
    chain: chain.map((c) => ({ name: c.name, via: c.via ? [c.via] : [] })),
    optimal: Math.max(1, pz.path.length - 2),
    triesLeft: CHAIN_TRIES - (st.tries ?? 0),
    score: run.score,
    results,
    remainingMs: run.q_started_at ? remaining(run, CHAIN_MS) : CHAIN_MS,
    limitMs: CHAIN_MS,
    duelId: run.duel_id,
  };
}

/** typed = ime igrača · '' = odustani / isteklo vrijeme */
export async function chainMove(userId: string, runId: number, round: number, typed: string) {
  const run = await runFor(userId, runId, 'lanac');
  if (!run || run.finished_at || run.current_index !== round || !run.q_started_at) return { view: await chainView(userId, runId) };
  const pz = await puzzle(run.question_ids[round]);
  if (!pz) return { view: await chainView(userId, runId) };
  const st = run.state as ChainState;
  const chain: ChainStep[] = st.chain?.length ? [...st.chain] : [{ name: pz.start, via: '' }];
  const tries = (st.tries ?? 0) + (typed.trim() ? 1 : 0);
  const late = Date.now() - new Date(run.q_started_at).getTime() > CHAIN_MS + GRACE_MS;
  let solved = false;
  let error: string | null = null;

  if (!late && typed.trim() && (st.tries ?? 0) < CHAIN_TRIES) {
    const last = chain[chain.length - 1].name;
    let j: Awaited<ReturnType<typeof judgeChain>> | null = null;
    try { j = await judgeChain(typed.trim().slice(0, 60), last, pz.target); } catch { error = 'Provjera trenutno ne radi – probaj ponovno.'; }
    if (j) {
      if (!j.name) error = `Ne prepoznajem nogometaša „${typed.trim()}”.`;
      else if (chain.some((c) => nkey(c.name) === nkey(j.name!))) error = `${j.name} je već u lancu.`;
      else if (!j.last.ok) error = j.last.sure ? `${j.name} i ${last} nisu bili suigrači.` : `Nisam siguran da su ${j.name} i ${last} igrali zajedno – probaj drugog.`;
      else {
        chain.push({ name: j.name, via: j.last.via });
        if (nkey(j.name) === nkey(pz.target)) solved = true;
        else if (j.target.ok) { chain.push({ name: pz.target, via: j.target.via }); solved = true; }
      }
    }
    if (!solved && tries < CHAIN_TRIES) {
      await db().from('solo_runs').update({ state: { ...st, chain, tries } }).eq('id', runId).eq('current_index', round);
      return { error, view: await chainView(userId, runId) };
    }
  }

  // kraj runde: spojeno, odustao, isteklo ili potrošeni pokušaji
  const steps = chain.length - 2;
  const optimal = Math.max(1, pz.path.length - 2);
  const points = solved ? Math.max(1, CHAIN_MAX - Math.max(0, steps - optimal)) : 0;
  const results = [...(st.results ?? []), { points, path: chain.map((c) => c.name), best: pz.path }];
  await rate(userId, 'lanac', 'g', run.question_ids[round], points / CHAIN_MAX);
  const score = run.score + points;
  const rounds = Math.min(CHAIN_ROUNDS, run.question_ids.length);
  const state = { chain: [], tries: 0, results };
  if (round + 1 >= rounds) {
    const record = await finish(run, score, { state, current_index: round + 1 });
    return { error, solved, points, record, view: await chainView(userId, runId) };
  }
  await db().from('solo_runs').update({ state, score, current_index: round + 1, q_started_at: null }).eq('id', runId).eq('current_index', round);
  // sat iduće runde kreće tek kad igrač klikne „Sljedeća runda”
  return { error, solved, points, record: false, view: await chainView(userId, runId, false), last: results[results.length - 1] };
}
