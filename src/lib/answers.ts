// Provjera slobodnog teksta, slojevi 1–4 (sloj 5 = AI sudac, u judge.ts):
// 1. normalizacija (mala slova, bez kvačica i interpunkcije)
// 2. prihvaćene varijante
// 3. samo prezime je dovoljno (osim ako pitanje traži puno ime)
// 4. tolerancija na tipfelere (kratki odgovori i brojevi moraju biti točni)

export type Verdict = 'correct' | 'wrong' | 'unsure';

const CHAR_MAP: Record<string, string> = {
  đ: 'd', Đ: 'd', ß: 'ss', æ: 'ae', ø: 'o', œ: 'oe', ł: 'l', ı: 'i', þ: 'th',
};

const NOISE = new Set(['fc', 'fk', 'nk', 'hnk', 'gnk', 'sk', 'cf', 'ac', 'afc', 'sc', 'the', 'i', 'and', 'od', 'de']);

export function normalize(input: string): string {
  return input
    .replace(/[đĐßæøœłıþ]/g, (c) => CHAR_MAP[c] ?? c)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function stripNoise(s: string) {
  const words = s.split(' ').filter((w) => !NOISE.has(w));
  return words.length ? words.join(' ') : s;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Koliko slova smije biti krivo s obzirom na duljinu. */
export function allowedTypos(len: number) {
  if (len <= 4) return 0;
  if (len <= 7) return 1;
  if (len <= 12) return 2;
  return 3;
}

const hasDigits = (s: string) => /\d/.test(s);

/** Iz "Sandro Tonali (promašili…)" ili "B) Bastoni" napravi čiste kandidate. */
export function candidatesFromAnswer(answer: string): string[] {
  const out = new Set<string>();
  const cleaned = answer.replace(/^[A-D]\)\s*/, '').replace(/\(.*?\)/g, '').trim();
  if (cleaned) out.add(cleaned);
  // "Jérôme Boateng i Kevin-Prince Boateng" → nije jedan odgovor, ostavljamo cijelo
  const beforeComma = cleaned.split(/[,;]/)[0]?.trim();
  if (beforeComma && beforeComma !== cleaned) out.add(beforeComma);
  return [...out];
}

export type MatchOptions = {
  /** Dopusti samo prezime (zadnju riječ) za odgovore koji izgledaju kao ime + prezime. */
  surnameOk?: boolean;
};

type Single = { verdict: Verdict; matched?: string; distance?: number };

function compareOne(typed: string, target: string, opts: MatchOptions): Single {
  const t = stripNoise(typed);
  const g = stripNoise(target);
  if (!t || !g) return { verdict: 'wrong' };
  if (t === g || typed === target) return { verdict: 'correct', matched: target, distance: 0 };

  // brojevi i godine moraju biti točni
  if (hasDigits(g) || hasDigits(t)) {
    const digitsT = t.match(/\d+/g)?.join(' ');
    const digitsG = g.match(/\d+/g)?.join(' ');
    if (digitsT !== digitsG) return { verdict: 'wrong' };
  }

  const d = levenshtein(t, g);
  const allowed = allowedTypos(g.length);
  if (d <= allowed) return { verdict: 'correct', matched: target, distance: d };

  const gWords = g.split(' ');
  const tWords = t.split(' ');

  // samo prezime
  if (opts.surnameOk !== false && gWords.length >= 2 && tWords.length === 1) {
    const surname = gWords[gWords.length - 1];
    const ds = levenshtein(t, surname);
    if (ds <= allowedTypos(surname.length)) return { verdict: 'correct', matched: target, distance: ds };
    // složena prezimena: "Kevin-Prince" / "van Nistelrooy" → zadnje dvije riječi
    const lastTwo = gWords.slice(-2).join('');
    if (levenshtein(t, lastTwo) <= allowedTypos(lastTwo.length)) return { verdict: 'correct', matched: target };
  }

  // upisao više od traženog ("Luka Modrić Real") ili obrnuto → siva zona
  const overlap = tWords.filter((w) => w.length > 2 && gWords.some((gw) => levenshtein(w, gw) <= allowedTypos(gw.length)));
  if (overlap.length > 0) return { verdict: 'unsure', matched: target, distance: d };

  // blizu, ali ne dovoljno
  if (d <= allowed + 2 && g.length > 4) return { verdict: 'unsure', matched: target, distance: d };

  return { verdict: 'wrong', distance: d };
}

export function checkText(typedRaw: string, answer: string, accepted: string[], opts: MatchOptions = {}): Single {
  const typed = normalize(typedRaw);
  if (!typed) return { verdict: 'wrong' };
  const targets = [...candidatesFromAnswer(answer), ...accepted].map(normalize).filter(Boolean);
  let best: Single = { verdict: 'wrong' };
  for (const target of new Set(targets)) {
    const r = compareOne(typed, target, opts);
    if (r.verdict === 'correct') return r;
    if (r.verdict === 'unsure' && best.verdict === 'wrong') best = r;
  }
  return best;
}

export type ListItem = { answer: string; accepted?: string[] };

export type ListResult = {
  hits: number[];            // indeksi pogođenih stavki
  unsure: { typed: string; item: number }[];
  wrong: string[];
};

/** Nabrajanje: svaka stavka zasebno, redoslijed nebitan, duplikati se ne broje. */
export function checkList(typedLines: string[], items: ListItem[], opts: MatchOptions = {}): ListResult {
  const hits = new Set<number>();
  const unsure: ListResult['unsure'] = [];
  const wrong: string[] = [];
  for (const line of typedLines.map((l) => l.trim()).filter(Boolean)) {
    let unsureItem = -1;
    let hit = -1;
    items.forEach((item, i) => {
      if (hit >= 0) return;
      const r = checkText(line, item.answer, item.accepted ?? [], opts);
      if (r.verdict === 'correct') hit = i;
      else if (r.verdict === 'unsure' && unsureItem < 0) unsureItem = i;
    });
    if (hit >= 0) hits.add(hit);
    else if (unsureItem >= 0 && !hits.has(unsureItem)) unsure.push({ typed: line, item: unsureItem });
    else wrong.push(line);
  }
  return { hits: [...hits].sort((a, b) => a - b), unsure, wrong };
}

/** ABC: prihvati "B", "b)", ili tekst opcije. */
export function checkChoice(typedRaw: string, options: string[], correctIndex: number): Verdict {
  const t = normalize(typedRaw);
  const letter = 'abcdefgh'[correctIndex];
  if (t === letter) return 'correct';
  if (/^[a-h]$/.test(t)) return 'wrong';
  const optText = normalize(options[correctIndex].replace(/^[A-H]\)\s*/, ''));
  return checkText(t, optText, []).verdict;
}
