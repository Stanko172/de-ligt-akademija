'use server';

import { getMe } from '@/lib/auth';
import { rate } from '@/lib/skill';
import { normalize } from '@/lib/answers';
import { listVerdict, localCheck, type Verdict } from '@/lib/check';
import { QUESTION_FIELDS, type Question } from '@/lib/data';
import { FLAG_REASONS, type FlagReason } from '@/lib/flags';
import { judge } from '@/lib/judge';
import { applyResult, type Result, type ReviewState } from '@/lib/srs';
import { createAdminClient } from '@/lib/supabase/admin';
import { awardXp } from '@/lib/xp-server';

export type CheckResponse = {
  verdict: Verdict;
  byAi: boolean;
  reason?: string;
  listHits?: number[];
};

/** Siva zona: lokalna provjera nije sigurna, pa pitamo AI suca. */
export async function judgeAnswer(questionId: number, typed: string): Promise<CheckResponse> {
  const me = await getMe();
  if (!me) throw new Error('Nisi prijavljen');
  const { data: q } = await createAdminClient().from('questions').select(QUESTION_FIELDS).eq('id', questionId).single<Question>();
  if (!q) throw new Error('Pitanje ne postoji');

  const local = localCheck(q, typed);
  if (!local.needsJudge) return { verdict: local.verdict, byAi: false, reason: local.reason, listHits: local.listHits };

  // Nabrajanje: sudac za svaku nesigurnu stavku
  if (local.unsure) {
    const hits = new Set(local.listHits ?? []);
    let usedAi = false;
    for (const u of local.unsure) {
      const item = q.list_items![u.item];
      const j = await judge(q.prompt, item.answer, item.accepted ?? [], u.typed);
      if (!j) continue;
      usedAi = true;
      await logJudgement(q.id, me.user.id, item.answer, u.typed, j.verdict, j.reason);
      if (j.verdict === 'correct') {
        hits.add(u.item);
        await addListAlias(q, u.item, u.typed);
      }
    }
    const { verdict, reason } = listVerdict(q, [...hits]);
    return { verdict, byAi: usedAi, reason, listHits: [...hits] };
  }

  const text = typed.trim();
  const j = await judge(q.prompt, q.answer, q.accepted, text);
  if (!j) return { verdict: local.verdict, byAi: false };
  await logJudgement(q.id, me.user.id, q.answer, text, j.verdict, j.reason);
  if (j.verdict === 'correct') await addAlias(q, text);
  return { verdict: j.verdict, byAi: true, reason: j.reason };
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

/** Član prijavljuje loše pitanje; AI ga odmah u pozadini popravi, makne ili ostavi. */
export async function flagQuestion(questionId: number, reason: FlagReason, note?: string): Promise<{ hidden: boolean; sentToAi: boolean }> {
  const me = await getMe();
  if (!me) throw new Error('Nisi prijavljen');
  if (!FLAG_REASONS.includes(reason)) throw new Error('Nepoznat razlog');

  const { error } = await me.supabase.from('question_flags').upsert(
    { question_id: questionId, user_id: me.user.id, reason, note: note?.trim().slice(0, 500) || null, resolved_at: null, ai_action: null, created_at: new Date().toISOString() },
    { onConflict: 'question_id,user_id' },
  );
  if (error) throw new Error(error.message);

  // prijava čeka admina (on odluči: sam, AI-jem ili arhiva) – AI se ne pokreće sam da ne troši tokene.
  // Dok admin ne odluči, pitanje je izvan treninga.
  const admin = createAdminClient();
  await admin.from('questions').update({ status: 'flagged' }).eq('id', questionId).eq('status', 'active');
  return { hidden: true, sentToAi: false };
}

/** Spremi rezultat i pomakni raspored ponavljanja. Klijent ovo zove u pozadini. */
export async function recordResult(input: {
  questionId: number;
  result: Result;
  typed?: string;
  autoVerdict?: Verdict;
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

  const [{ error }] = await Promise.all([
    sb.from('reviews').upsert({ user_id: uid, question_id: input.questionId, ...next }),
    sb.from('attempts').insert({
      user_id: uid,
      question_id: input.questionId,
      result: input.result,
      typed_answer: input.typed?.trim() || null,
      auto_verdict: input.autoVerdict ?? null,
    }),
  ]);
  if (error) throw new Error(error.message);
  // razina igrača i težina pitanja (samo prvi put za ovo pitanje)
  await rate(uid, 'quiz', 'q', input.questionId, input.result === 'znao' ? 1 : input.result === 'napola' ? 0.5 : 0);
  // XP za točan odgovor u treningu (dnevni strop), isto pitanje isti dan samo jednom
  if (input.result === 'znao') await awardXp(uid, 'training', 2, `${input.questionId}:${new Date().toISOString().slice(0, 10)}`, me.profile.team_id);
  return { learnedNow: !prev?.learned_at && !!next.learned_at };
}
