// Liga mjeseca – čista logika (bez baze), da se može testirati.
// Bodovi po plasmanu dana kao u F1, računa se 20 najboljih dana, zadnja 3 dana u mjesecu nose dvostruko.

export const F1_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const PLAYED_POINTS = 1; // svatko tko odigra dobije barem 1
export const BEST_DAYS = 20;
export const FINALE_DAYS = 3;

export type Play = { day: string; user_id: string; score: number; correct?: number; finished_at: string };

export type DayRow = Play & { rank: number; points: number };

/** Dan u formatu YYYY-MM-DD prema lokalnom vremenu (Sarajevo/Zagreb). */
export function localDay(d = new Date(), tz = 'Europe/Sarajevo') {
  return d.toLocaleDateString('en-CA', { timeZone: tz });
}

export function daysInMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Je li dan u finišu (zadnja 3 dana mjeseca) – tada bodovi vrijede dvostruko. */
export function isFinaleDay(day: string) {
  const d = Number(day.slice(8, 10));
  return d > daysInMonth(day.slice(0, 7)) - FINALE_DAYS;
}

export function multiplier(day: string) {
  return isFinaleDay(day) ? 2 : 1;
}

/** Poredak jednog dana: više bodova je bolje; kod istih bodova bolji je tko je prije završio. */
export function rankDay(plays: Play[]): DayRow[] {
  const sorted = [...plays].sort((a, b) => b.score - a.score || a.finished_at.localeCompare(b.finished_at));
  return sorted.map((p, i) => ({ ...p, rank: i + 1, points: (F1_POINTS[i] ?? PLAYED_POINTS) * multiplier(p.day) }));
}

export type Standing = {
  user_id: string;
  points: number;
  /** svi bodovi, i oni izvan 20 najboljih dana */
  raw: number;
  days: number;
  wins: number;
  dayPoints: number[];
  canStillWin: boolean;
};

const sumBest = (pts: number[], n = BEST_DAYS) => [...pts].sort((a, b) => b - a).slice(0, n).reduce((s, x) => s + x, 0);

/** Ljestvica mjeseca. `today` služi za "još može do kapetana" (preostali dani). */
export function monthStandings(plays: Play[], month: string, today = localDay()): Standing[] {
  const inMonth = plays.filter((p) => p.day.startsWith(month));
  const byDay = new Map<string, Play[]>();
  for (const p of inMonth) byDay.set(p.day, [...(byDay.get(p.day) ?? []), p]);

  const per = new Map<string, { pts: number[]; wins: number }>();
  for (const dayPlays of byDay.values()) {
    for (const r of rankDay(dayPlays)) {
      const s = per.get(r.user_id) ?? { pts: [], wins: 0 };
      s.pts.push(r.points);
      if (r.rank === 1) s.wins++;
      per.set(r.user_id, s);
    }
  }

  // preostali dani u mjesecu (danas se računa ako još nije gotov za igrača – pojednostavljeno: od sutra)
  const remaining: string[] = [];
  if (today.startsWith(month)) {
    const total = daysInMonth(month);
    for (let d = Number(today.slice(8, 10)) + 1; d <= total; d++) remaining.push(`${month}-${String(d).padStart(2, '0')}`);
  }
  const todayOpen = today.startsWith(month);

  const rows: Standing[] = [...per.entries()].map(([user_id, s]) => ({
    user_id,
    points: sumBest(s.pts),
    raw: s.pts.reduce((a, b) => a + b, 0),
    days: s.pts.length,
    wins: s.wins,
    dayPoints: s.pts,
    canStillWin: false,
  }));
  rows.sort((a, b) => b.points - a.points || b.wins - a.wins || b.raw - a.raw);

  const leader = rows[0]?.points ?? 0;
  for (const r of rows) {
    if (!todayOpen) {
      r.canStillWin = r.points === leader && rows[0] === r;
      continue;
    }
    const future = remaining.map((d) => F1_POINTS[0] * multiplier(d));
    const best = sumBest([...r.dayPoints, ...future]);
    r.canStillWin = rows[0] === r || best > leader;
  }
  return rows;
}

/** Niz uzastopnih dana s odigranim kvizom, do danas (ili jučer, ako danas još nije igrao). */
export function dayStreak(days: string[], today = localDay()) {
  const set = new Set(days);
  const prev = (d: string) => {
    const t = new Date(d + 'T12:00:00Z');
    t.setUTCDate(t.getUTCDate() - 1);
    return t.toISOString().slice(0, 10);
  };
  let d = set.has(today) ? today : prev(today);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = prev(d);
  }
  return n;
}

export function bestStreak(days: string[]) {
  const sorted = [...new Set(days)].sort();
  let best = 0;
  let cur = 0;
  let last = '';
  for (const d of sorted) {
    const t = new Date(d + 'T12:00:00Z');
    t.setUTCDate(t.getUTCDate() - 1);
    cur = last === t.toISOString().slice(0, 10) ? cur + 1 : 1;
    best = Math.max(best, cur);
    last = d;
  }
  return best;
}

export function prevMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export const MONTHS_HR = ['siječanj', 'veljača', 'ožujak', 'travanj', 'svibanj', 'lipanj', 'srpanj', 'kolovoz', 'rujan', 'listopad', 'studeni', 'prosinac'];

export function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  const name = MONTHS_HR[m - 1];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}.`;
}

/** Bodovi jednog odgovora: točno 100 + do 50 za brzinu, napola 50, krivo 0. */
export function answerPoints(verdict: 'correct' | 'partial' | 'wrong', elapsedMs: number, limitMs: number) {
  if (verdict === 'wrong') return 0;
  if (verdict === 'partial') return 50;
  const speed = Math.max(0, 1 - elapsedMs / limitMs);
  return 100 + Math.round(50 * speed);
}
