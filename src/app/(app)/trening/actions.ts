'use server';

import { getMe } from '@/lib/auth';
import { checkChoice, checkList, checkText, normalize } from '@/lib/answers';
import { QUESTION_FIELDS, type Question } from '@/lib/data';
import { judge } from '@/lib/judge';
import { applyResult, type Result, type ReviewState } from '@/lib/srs';
import { createAdminClient } from '@/lib/supabase/admin';
import { isListFormat } from '@/lib/topics';

export type CheckResponse = {
  verdict: 'correct' | 'partial' | 'wrong';
  suggestion: Result;
  byAi: boolean;
  reason?: string;
  listHits?: number[];
};

async function loadQuestion(id: number) {
  const me = await getMe();
  if (!me) throw new Error('Nisi prijavljen');
  const { data } = await me.supabase.from('questions').select(QUESTION_FIELDS).eq('id', id).single<Question>();
  if (!data) throw new Error('Pitanje ne postoji');
  return { me, q: data };
}

const toSuggestion = (v: CheckResponse['verdict']): Result => (v === 'correct' ? 'znao' : v === 'partial' ? 'napola' : 'nisam');

/** Provjeri upisani odgovor: slojevi 1–4 lokalno, siva zona ide AI sucu. */
export async function checkAnswer(questionId: number, typed: string): Promise<CheckResponse> {
  const { me, q } = await loadQuestion(questionId);
  const text = typed.trim();
  if (!text) return { verdict: 'wrong', suggestion: 'nisam', byAi: false };

  // ABC
  if (q.format === 'ABC' && q.options && q.correct_option != null) {
    const v = checkChoice(text, q.options, q.correct_option);
    if (v !== 'unsure') {
      const verdict = v === 'correct' ? 'correct' : 'wrong';
      return { verdict, suggestion: toSuggestion(verdict), byAi: false };
    }
  }

  // Nabrajanje / Damoklov mač
  if (isListFormat(q.format) && q.list_items?.length) {
    const lines = text.split(/\n|,|;/);
    const r = checkList(lines, q.list_items, { surnameOk: !q.needs_full_name });
    const hits = new Set(r.hits);
    // nesigurne stavke pitaj AI suca jednu po jednu
    for (const u of r.unsure) {
      const item = q.list_items[u.item];
      const j = await judge(q.prompt, item.answer, item.accepted ?? [], u.typed);
      if (j) await logJudgement(q.id, me.user.id, item.answer, u.typed, j.verdict, j.reason);
      if (j?.verdict === 'correct') {
        hits.add(u.item);
        await addListAlias(q, u.item, u.typed);
      }
    }
    const needed = q.list_items.length - (q.revealed_item ? 1 : 0);
    const got = [...hits].filter((i) => q.list_items![i].answer !== q.revealed_item).length;
    const ratio = needed ? got / needed : 0;
    const verdict = ratio >= 0.999 ? 'correct' : ratio >= 0.5 ? 'partial' : 'wrong';
    return { verdict, suggestion: toSuggestion(verdict), byAi: r.unsure.length > 0, listHits: [...hits], reason: `${got} od ${needed}` };
  }

  // slobodan tekst
  const local = checkText(text, q.answer, q.accepted, { surnameOk: !q.needs_full_name });
  if (local.verdict === 'correct') return { verdict: 'correct', suggestion: 'znao', byAi: false };

  // Ako lokalna provjera kaže "krivo", a odgovor ima više dijelova (npr. dva igrača), ipak pitaj suca.
  const multiPart = /\s(i|,)\s|,/.test(q.answer.replace(/\(.*?\)/g, ''));
  if (local.verdict === 'wrong' && !multiPart) return { verdict: 'wrong', suggestion: 'nisam', byAi: false };

  const j = await judge(q.prompt, q.answer, q.accepted, text);
  if (!j) {
    // nema AI-ja: siva zona → neka član sam odluči, predloži "napola"
    return { verdict: local.verdict === 'unsure' ? 'partial' : 'wrong', suggestion: local.verdict === 'unsure' ? 'napola' : 'nisam', byAi: false };
  }
  await logJudgement(q.id, me.user.id, q.answer, text, j.verdict, j.reason);
  if (j.verdict === 'correct') await addAlias(q, text);
  return { verdict: j.verdict, suggestion: toSuggestion(j.verdict), byAi: true, reason: j.reason };
}

async function logJudgement(questionId: number, userId: string, expected: string, typed: string, verdict: string, reason: string) {
  await createAdminClient().from('ai_judgements').insert({ question_id: questionId, user_id: userId, expected, typed, verdict, reason });
}

/** Odgovor koji je AI prihvatio postaje varijanta, pa drugi put ne treba AI. */
async function addAlias(q: Question, typed: string) {
  const n = normalize(typed);
  if (!n || q.accepted.some((a) => normalize(a) === n)) return;
  await createAdminClient().from('questions').update({ accepted: [...q.accepted, typed.trim()] }).eq('id', q.id);
}

async function addListAlias(q: Question, index: number, typed: string) {
  const items = [...(q.list_items ?? [])];
  const item = items[index];
  if (!item || (item.accepted ?? []).some((a) => normalize(a) === normalize(typed))) return;
  items[index] = { ...item, accepted: [...(item.accepted ?? []), typed.trim()] };
  await createAdminClient().from('questions').update({ list_items: items }).eq('id', q.id);
}

/** Spremi ocjenu (Nisam / Napola / Znao) i pomakni raspored ponavljanja. */
export async function recordResult(input: {
  questionId: number;
  result: Result;
  typed?: string;
  autoVerdict?: CheckResponse['verdict'];
}): Promise<{ learnedNow: boolean }> {
  const me = await getMe();
  if (!me) throw new Error('Nisi prijavljen');
  const sb = me.supabase;
  const uid = me.user.id;

  const { data: prev } = await sb
    .from('reviews')
    .select('*')
    .eq('user_id', uid)
    .eq('question_id', input.questionId)
    .maybeSingle<ReviewState>();
  const next = applyResult(prev ?? null, input.result);

  const { error } = await sb.from('reviews').upsert({ user_id: uid, question_id: input.questionId, ...next });
  if (error) throw new Error(error.message);
  await sb.from('attempts').insert({
    user_id: uid,
    question_id: input.questionId,
    result: input.result,
    typed_answer: input.typed?.trim() || null,
    auto_verdict: input.autoVerdict ?? null,
  });
  return { learnedNow: !prev?.learned_at && !!next.learned_at };
}
