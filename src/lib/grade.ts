import 'server-only';
import { checkText, normalize } from './answers';
import { listVerdict, localCheck, type Verdict } from './check';
import type { Question } from './data';
import { judge } from './judge';
import { createAdminClient } from './supabase/admin';

export type Graded = { verdict: Verdict; reason?: string; listHits?: number[]; colHits?: boolean[]; byAi: boolean };

/** Ocjena odgovora na serveru (za dnevni kviz, duele i kvizove ekipe).
 *  Isto kao u treningu: prvo lokalna provjera, AI sudac samo za sivu zonu, a odgovor koji AI prihvati postaje varijanta. */
export async function gradeAnswer(q: Question, typedRaw: string, slots: string[] | undefined, userId: string, opts: { learn?: boolean } = {}): Promise<Graded> {
  const learn = opts.learn ?? true;
  const assoc = q.format === 'Asocijacija' && (q.list_items?.length ?? 0) >= 2 && slots && slots.length === q.list_items!.length + 1;
  if (assoc) {
    const cols = q.list_items!.map((it, k) => checkText(slots[k] ?? '', it.answer, it.accepted ?? []).verdict === 'correct');
    const final = (slots[q.list_items!.length] ?? '').trim();
    const colsOk = cols.filter(Boolean).length;
    let fv: Verdict = 'wrong';
    let byAi = false;
    if (final) {
      const r = await gradeText(q, final, userId, learn);
      fv = r.verdict;
      byAi = r.byAi;
    }
    return {
      verdict: fv === 'correct' ? 'correct' : colsOk >= 2 || fv === 'partial' ? 'partial' : 'wrong',
      reason: `${colsOk}/${cols.length} stupca${fv === 'correct' ? ' + konačno' : ''}`,
      colHits: cols,
      byAi,
    };
  }
  return gradeText(q, typedRaw, userId, learn);
}

async function gradeText(q: Question, typedRaw: string, userId: string, learn: boolean): Promise<Graded> {
  const typed = typedRaw.trim();
  if (!typed) return { verdict: 'wrong', byAi: false };
  const local = localCheck(q, typed);
  if (!local.needsJudge) return { verdict: local.verdict, reason: local.reason, listHits: local.listHits, byAi: false };

  if (local.unsure) {
    const hits = new Set(local.listHits ?? []);
    let usedAi = false;
    for (const u of local.unsure) {
      const item = q.list_items![u.item];
      const j = await judge(q.prompt, item.answer, item.accepted ?? [], u.typed);
      if (!j) continue;
      usedAi = true;
      await log(q.id, userId, item.answer, u.typed, j.verdict, j.reason);
      if (j.verdict === 'correct') {
        hits.add(u.item);
        if (learn) await addListAlias(q, u.item, u.typed);
      }
    }
    const { verdict, reason } = listVerdict(q, [...hits]);
    return { verdict, reason, listHits: [...hits], byAi: usedAi };
  }

  const j = await judge(q.prompt, q.answer, q.accepted, typed);
  if (!j) return { verdict: local.verdict, byAi: false };
  await log(q.id, userId, q.answer, typed, j.verdict, j.reason);
  if (j.verdict === 'correct' && learn) await addAlias(q, typed);
  return { verdict: j.verdict, reason: j.reason, byAi: true };
}

async function log(questionId: number, userId: string, expected: string, typed: string, verdict: string, reason: string) {
  if (questionId <= 0) return;
  await createAdminClient().from('ai_judgements').insert({ question_id: questionId, user_id: userId, expected, typed, verdict, reason });
}

async function addAlias(q: Question, typed: string) {
  const n = normalize(typed);
  if (q.id <= 0 || !n || q.accepted.some((a) => normalize(a) === n)) return;
  await createAdminClient().from('questions').update({ accepted: [...q.accepted, typed.trim()] }).eq('id', q.id);
}

async function addListAlias(q: Question, index: number, typed: string) {
  if (q.id <= 0) return;
  const items = [...(q.list_items ?? [])];
  const item = items[index];
  if (!item || (item.accepted ?? []).some((a) => normalize(a) === normalize(typed))) return;
  items[index] = { ...item, accepted: [...(item.accepted ?? []), typed.trim()] };
  await createAdminClient().from('questions').update({ list_items: items }).eq('id', q.id);
}

/** Pitanje bez odgovora – ide u preglednik dok se igra (da se odgovor ne vidi u mrežnom prometu). */
export function hideAnswers(q: Question): Question {
  return {
    ...q,
    answer: '',
    accepted: [],
    explanation: null,
    correct_option: null,
    source_url: null,
    source_label: null,
    trick: null,
    list_items: q.list_items ? q.list_items.map((it) => (q.revealed_item && q.revealed_item.toLowerCase().split(',').map((s) => s.trim()).includes(it.answer.toLowerCase()) ? { answer: it.answer } : { answer: '' })) : null,
    lineup: q.lineup ? { ...q.lineup, players: q.lineup.players.map((p) => (p.hidden ? { ...p, name: '' } : p)) } : q.lineup,
  };
}

/** Koliko vremena ima igrač po formatu pitanja. */
export function timeLimitMs(format: string) {
  switch (format) {
    case 'ABC':
      return 20000;
    case 'Otvoreno':
    case 'Slika':
      return 30000;
    case 'Karijera':
    case 'Tragovi':
      return 45000;
    default:
      return 60000; // postava, nabrajanje, asocijacija, damoklov mač
  }
}

/** Mala tolerancija za mrežu, da kašnjenje ne pojede odgovor. */
export const GRACE_MS = 4000;
