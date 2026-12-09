import 'server-only';
import { localDay } from './league';
import { finishRun, getRun, type Run } from './solo';
import { GRACE_MS } from './grade';
import { createAdminClient } from './supabase/admin';
import { normalize } from './answers';
import { BINGO_CATS, BINGO_CELLS, BINGO_DECK, BINGO_MS } from './bingo';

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

type Item = { id: number; payload: Record<string, unknown>; difficulty?: number };

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

async function items(game: MiniGame): Promise<Item[]> {
  const { data } = await db().from('game_items').select('id,payload,difficulty').eq('game', game).eq('status', 'active').order('id');
  return (data ?? []) as Item[];
}

async function itemsById(ids: number[]): Promise<Map<number, Record<string, unknown>>> {
  const { data } = await db().from('game_items').select('id,payload').in('id', ids);
  return new Map((data ?? []).map((r) => [r.id as number, r.payload as Record<string, unknown>]));
}

export async function pickMiniContent(game: MiniGame, forDuel = false): Promise<number[]> {
  if (game === 'lanac') return chainPairs(await items('bingo'));
  const all = await items(game);
  if (game === 'visanize') {
    // jedna kategorija po igri, nasumičan niz
    // samo kategorije s dovoljno pojmova
    const counts = new Map<string, number>();
    for (const i of all) counts.set(i.payload.cat as string, (counts.get(i.payload.cat as string) ?? 0) + 1);
    const cats = [...counts.entries()].filter(([, n]) => n >= 8).map(([c]) => c);
    if (!cats.length) return [];
    const cat = cats[Math.floor(Math.random() * cats.length)];
    // izbjegni dva ista broja zaredom (inače je „jednako” prečesto i dosadno)
    const pool = shuffle(all.filter((i) => i.payload.cat === cat));
    const seq: Item[] = [];
    while (pool.length) {
      const prev = seq[seq.length - 1]?.payload.value;
      const k = pool.findIndex((i) => i.payload.value !== prev);
      seq.push(pool.splice(k >= 0 ? k : 0, 1)[0]);
    }
    return seq.map((i) => i.id).slice(0, 40);
  }
  if (game === 'redoslijed') {
    // 5 rundi po 4 događaja; u rundi su godine različite
    const pool = shuffle(all);
    const rounds: number[][] = [];
    for (let r = 0; r < ORDER_ROUNDS; r++) {
      const round: Item[] = [];
      for (const it of pool) {
        if (round.length === ORDER_SIZE) break;
        if (rounds.flat().includes(it.id) || round.some((x) => x.payload.year === it.payload.year)) continue;
        round.push(it);
      }
      if (round.length < ORDER_SIZE) break;
      rounds.push(round.map((x) => x.id));
    }
    // od lakših rundi prema težima
    const dOf = new Map(all.map((i) => [i.id, i.difficulty ?? 2]));
    const avg = (r: number[]) => r.reduce((a, id) => a + (dOf.get(id) ?? 2), 0) / r.length;
    return rounds.sort((a, b) => avg(a) - avg(b)).flat();
  }
  if (game === 'uljez') {
    // mješavina 3 lake · 4 srednje · 3 teške (koliko ima), poredano od lakših prema težima
    const by = (d: number) => shuffle(all.filter((i) => (i.difficulty ?? 2) === d));
    const plan: [number, number][] = [[1, 3], [2, 4], [3, 3]];
    const picked: Item[] = plan.flatMap(([d, n]) => by(d).slice(0, n));
    const rest = shuffle(all.filter((i) => !picked.includes(i)));
    const ten = [...picked, ...rest].slice(0, ODD_ROUNDS);
    return ten.sort((a, b) => (a.difficulty ?? 2) - (b.difficulty ?? 2)).map((i) => i.id);
  }
  if (game === 'bingo') return bingoBoard(all);
  // veze: ista slagalica za sve taj dan; dvoboj dobiva neku drugu (da je nitko nije već riješio danas)
  if (!all.length) return [];
  const today = await vezeDay(all);
  if (!forDuel || all.length < 2) return [today];
  const others = all.filter((i) => i.id !== today);
  return [others[Math.floor(Math.random() * others.length)].id];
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
  const fresh = all.filter((i) => !lastUsed.has(i.id));
  const pick = fresh.length ? fresh[0] : [...all].sort((a, b) => (lastUsed.get(a.id) ?? '').localeCompare(lastUsed.get(b.id) ?? ''))[0];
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

const tagsOf = (p: Record<string, unknown> | undefined) => ((p?.tags ?? []) as string[]);

function bingoBoard(all: Item[]): number[] {
  const fits = (it: Item, ci: number) => tagsOf(it.payload).includes(BINGO_CATS[ci].key);
  const ok = BINGO_CATS.map((_, ci) => all.filter((it) => fits(it, ci)).length >= 4);
  const pick = (group: string, n: number) => shuffle(BINGO_CATS.map((c, i) => ({ c, i })).filter((x) => x.c.group === group && ok[x.i])).slice(0, n).map((x) => x.i);
  for (let attempt = 0; attempt < 30; attempt++) {
    const cells = shuffle([...pick('club', 6), ...pick('nat', 4), ...pick('trophy', 4), ...pick('pos', 2)]);
    if (cells.length !== BINGO_CELLS) continue;
    // svako polje mora imati svog igrača u špilu (sparivanje, Kuhn)
    const owner = new Map<number, number>(); // id igrača → polje
    const order = shuffle(all);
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
    const extra = shuffle(all.filter((it) => !owner.has(it.id))).slice(0, BINGO_DECK - must.length).map((it) => it.id);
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
    const record = await finish(run, score, { state, current_index: next });
    return { ...(await bingoView(userId, runId))!, record };
  }
  await db().from('solo_runs').update({ state, score, current_index: next, q_started_at: null }).eq('id', runId).eq('current_index', pos);
  return { ...(await bingoView(userId, runId))!, record: false };
}

// ───────────────────────── Lanac ─────────────────────────
// Poveži dva igrača preko igrača koji su igrali u istom klubu. question_ids = [start1, cilj1, start2, cilj2, start3, cilj3]

export const CHAIN_ROUNDS = 3;
export const CHAIN_MS = 60000;
export const CHAIN_MAX = 5;

const clubsOf = (p?: Record<string, unknown>) => tagsOf(p).filter((t) => t.startsWith('club:'));
const clubLabel = (key: string) => BINGO_CATS.find((c) => c.key === key)?.label ?? key;
const shared = (a?: Record<string, unknown>, b?: Record<string, unknown>) => clubsOf(a).filter((c) => clubsOf(b).includes(c));

/** BFS: najkraći put (broj koraka) između dva igrača. */
function chainDist(all: Item[], from: number, to: number) {
  const by = new Map(all.map((i) => [i.id, i]));
  const prev = new Map<number, number>([[from, -1]]);
  let frontier = [from];
  for (let d = 1; d <= 6 && frontier.length; d++) {
    const nxt: number[] = [];
    for (const id of frontier) {
      for (const it of all) {
        if (prev.has(it.id) || !shared(by.get(id)?.payload, it.payload).length) continue;
        prev.set(it.id, id);
        if (it.id === to) {
          const path = [to];
          let c = id;
          while (c !== -1) { path.unshift(c); c = prev.get(c)!; }
          return { d, path };
        }
        nxt.push(it.id);
      }
    }
    frontier = nxt;
  }
  return null;
}

function chainPairs(all: Item[]): number[] {
  const withClubs = all.filter((i) => clubsOf(i.payload).length);
  const out: number[] = [];
  const used = new Set<number>();
  for (let attempt = 0; attempt < 200 && out.length < CHAIN_ROUNDS * 2; attempt++) {
    const [a, b] = shuffle(withClubs).slice(0, 2);
    if (used.has(a.id) || used.has(b.id)) continue;
    const r = chainDist(withClubs, a.id, b.id);
    // 1 igrač između (lakše) ili 2 (teže) – prva runda lakša
    const want = out.length === 0 ? [2] : [2, 3];
    if (!r || !want.includes(r.d)) continue;
    out.push(a.id, b.id);
    used.add(a.id).add(b.id);
  }
  return out;
}

type ChainState = { chain?: number[]; results?: { points: number; path: string[]; best: string[] }[] };

async function chainPool() {
  return items('bingo');
}

export async function chainView(userId: string, runId: number, clock = true) {
  let run = await runFor(userId, runId, 'lanac');
  if (!run) return null;
  const pool = await chainPool();
  const by = new Map(pool.map((i) => [i.id, i]));
  const name = (id: number) => (by.get(id)?.payload.name as string) ?? '?';
  const st = run.state as ChainState;
  const rounds = Math.floor(run.question_ids.length / 2);
  const results = st.results ?? [];
  const done = !!run.finished_at || run.current_index >= rounds;
  if (done) return { done: true as const, score: run.score, rounds, results, duelId: run.duel_id };
  if (!run.q_started_at && clock) run = await startClock(run);
  const r = run.current_index;
  const start = run.question_ids[r * 2];
  const target = run.question_ids[r * 2 + 1];
  const chain = st.chain?.length ? st.chain : [start];
  const best = chainDist(pool.filter((i) => clubsOf(i.payload).length), start, target);
  return {
    done: false as const,
    round: r,
    rounds,
    start: name(start),
    target: { name: name(target) },
    chain: chain.map((id, i) => ({ name: name(id), via: i ? shared(by.get(chain[i - 1])?.payload, by.get(id)?.payload).map(clubLabel) : [] })),
    optimal: best ? best.d - 1 : 1,
    names: pool.filter((i) => clubsOf(i.payload).length).map((i) => i.payload.name as string).sort((a, b) => a.localeCompare(b, 'hr')),
    score: run.score,
    results,
    remainingMs: remaining(run, CHAIN_MS),
    limitMs: CHAIN_MS,
    duelId: run.duel_id,
  };
}

/** typed = ime igrača · '' = odustani / isteklo vrijeme */
export async function chainMove(userId: string, runId: number, round: number, typed: string) {
  const run = await runFor(userId, runId, 'lanac');
  if (!run || run.finished_at || run.current_index !== round || !run.q_started_at) return { view: await chainView(userId, runId) };
  const pool = await chainPool();
  const by = new Map(pool.map((i) => [i.id, i]));
  const name = (id: number) => (by.get(id)?.payload.name as string) ?? '?';
  const st = run.state as ChainState;
  const start = run.question_ids[round * 2];
  const target = run.question_ids[round * 2 + 1];
  const chain = st.chain?.length ? [...st.chain] : [start];
  const late = Date.now() - new Date(run.q_started_at).getTime() > CHAIN_MS + GRACE_MS;
  const best = chainDist(pool.filter((i) => clubsOf(i.payload).length), start, target);
  const optimal = best ? best.d - 1 : 1;
  let solved = false;
  let error: string | null = null;

  if (!late && typed.trim()) {
    const t = normalize(typed);
    const hits = pool.filter((i) => normalize(i.payload.name as string) === t);
    const loose = hits.length ? hits : pool.filter((i) => normalize(i.payload.name as string).split(' ').pop() === t || normalize(i.payload.name as string).includes(t));
    const pick = loose.length === 1 ? loose[0] : null;
    const last = chain[chain.length - 1];
    if (!pick) error = loose.length > 1 ? 'Više igrača odgovara – upiši puno ime.' : 'Tog igrača nema u igri – odaberi s popisa.';
    else if (chain.includes(pick.id)) error = `${pick.payload.name} je već u lancu.`;
    else if (!shared(by.get(last)?.payload, pick.payload).length) error = `${pick.payload.name} i ${name(last)} nisu igrali u istom klubu.`;
    else {
      chain.push(pick.id);
      if (pick.id === target) solved = true;
      else if (shared(pick.payload, by.get(target)?.payload).length) { chain.push(target); solved = true; }
    }
    if (!solved) {
      await db().from('solo_runs').update({ state: { ...st, chain } }).eq('id', runId).eq('current_index', round);
      return { error, view: await chainView(userId, runId) };
    }
  }

  // kraj runde: riješeno ili odustao/isteklo
  const steps = chain.length - 2; // igrači između
  const points = solved ? Math.max(1, CHAIN_MAX - Math.max(0, steps - optimal)) : 0;
  const results = [...(st.results ?? []), { points, path: chain.map(name), best: best ? best.path.map(name) : [] }];
  const score = run.score + points;
  const rounds = Math.floor(run.question_ids.length / 2);
  const state = { chain: [], results };
  if (round + 1 >= rounds) {
    const record = await finish(run, score, { state, current_index: round + 1 });
    return { solved, points, record, view: await chainView(userId, runId) };
  }
  await db().from('solo_runs').update({ state, score, current_index: round + 1, q_started_at: null }).eq('id', runId).eq('current_index', round);
  // sat iduće runde kreće tek kad igrač klikne „Sljedeća runda”
  return { solved, points, record: false, view: await chainView(userId, runId, false), last: results[results.length - 1] };
}
