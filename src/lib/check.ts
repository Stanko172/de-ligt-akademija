// Lokalna provjera odgovora (slojevi 1–4). Radi i u pregledniku, bez čekanja servera.
// Ako je odgovor u sivoj zoni, `needsJudge` kaže da treba pitati AI suca na serveru.

import { checkChoice, checkList, checkText } from './answers';
import type { Result } from './srs';
import { isListFormat } from './topics';

export type Verdict = 'correct' | 'partial' | 'wrong';

export type CheckableQuestion = {
  prompt: string;
  answer: string;
  accepted: string[];
  format: string;
  options: string[] | null;
  correct_option: number | null;
  list_items: { answer: string; accepted?: string[] }[] | null;
  revealed_item: string | null;
  needs_full_name: boolean;
};

export type LocalCheck = {
  verdict: Verdict;
  needsJudge: boolean;
  listHits?: number[];
  /** stavke nabrajanja koje treba dati sucu */
  unsure?: { typed: string; item: number }[];
  reason?: string;
};

export const verdictToResult = (v: Verdict): Result => (v === 'correct' ? 'znao' : v === 'partial' ? 'napola' : 'nisam');

/** Otkrivene stavke Damoklova mača; može ih biti više, odvojenih zarezom. */
export function revealedSet(q: Pick<CheckableQuestion, 'revealed_item'>) {
  return new Set((q.revealed_item ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
}

export function listVerdict(q: CheckableQuestion, hits: number[]): { verdict: Verdict; reason: string } {
  const items = q.list_items ?? [];
  const revealed = revealedSet(q);
  const isRevealed = (i: number) => revealed.has((items[i]?.answer ?? '').toLowerCase());
  const needed = items.filter((_, i) => !isRevealed(i)).length;
  const got = hits.filter((i) => !isRevealed(i)).length;
  const ratio = needed ? got / needed : 0;
  return { verdict: ratio >= 0.999 ? 'correct' : ratio >= 0.5 ? 'partial' : 'wrong', reason: `${got} od ${needed}` };
}

export function localCheck(q: CheckableQuestion, typedRaw: string): LocalCheck {
  const text = typedRaw.trim();
  if (!text) return { verdict: 'wrong', needsJudge: false };

  if (q.format === 'ABC' && q.options && q.correct_option != null) {
    const v = checkChoice(text, q.options, q.correct_option);
    if (v !== 'unsure') return { verdict: v === 'correct' ? 'correct' : 'wrong', needsJudge: false };
  }

  if (isListFormat(q.format) && q.list_items?.length) {
    const r = checkList(text.split(/\n|,|;/), q.list_items, { surnameOk: !q.needs_full_name });
    const { verdict, reason } = listVerdict(q, r.hits);
    return { verdict, reason, listHits: r.hits, unsure: r.unsure, needsJudge: r.unsure.length > 0 };
  }

  const local = checkText(text, q.answer, q.accepted, { surnameOk: !q.needs_full_name });
  if (local.verdict === 'correct') return { verdict: 'correct', needsJudge: false };
  // odgovor s više dijelova (npr. dva igrača) uvijek ide sucu
  const multiPart = /\s(i|,)\s|,/.test(q.answer.replace(/\(.*?\)/g, ''));
  if (local.verdict === 'wrong' && !multiPart) return { verdict: 'wrong', needsJudge: false };
  return { verdict: local.verdict === 'unsure' ? 'partial' : 'wrong', needsJudge: true };
}
