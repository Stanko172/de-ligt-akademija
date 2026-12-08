import 'server-only';
import { askJson, hasAi, MODELS } from './ai';
import type { Question } from './data';
import type { AnswerResult, OpenResult } from './daily-quiz';
import { gradeAnswer, GRACE_MS, hideAnswers, timeLimitMs } from './grade';
import { answerPoints } from './league';
import { playOrder, shuffleOptions } from './shuffle';
import { createAdminClient } from './supabase/admin';
import { awardXp } from './xp-server';

export const TEAM_QUIZ_FORMATS = ['Otvoreno', 'ABC', 'Nabrajanje', 'Slika'] as const;
export const MAX_QUESTIONS = 15;
export const WEEKLY_PUBLISH_LIMIT = 3;

export type TQQ = {
  id: number;
  quiz_id: number;
  position: number;
  format: string;
  kind: string;
  prompt: string;
  answer: string;
  accepted: string[];
  options: string[] | null;
  correct_option: number | null;
  list_items: { answer: string; accepted?: string[] }[] | null;
  image_url: string | null;
  explanation: string | null;
  ai_note: string | null;
  ai_checked_at?: string | null;
};

export type TeamQuiz = { id: number; team_id: number; title: string; created_by: string | null; status: 'draft' | 'published' | 'archived'; created_at: string; published_at: string | null; visibility: 'team' | 'public'; hidden_reason: string | null };

/** Smije li igrač vidjeti/igrati kviz: vlastita ekipa ili javni (i nije skriven zbog prijava). */
export function canPlay(quiz: TeamQuiz, teamId: number | null) {
  if (quiz.status !== 'published') return false;
  if (quiz.team_id === teamId) return true;
  return quiz.visibility === 'public' && !quiz.hidden_reason;
}

/** Pitanje kviza ekipe u obliku običnog pitanja (da ga prikaže isti ekran). Negativan id = nije iz baze pitanja. */
export function asQuestion(t: TQQ): Question {
  return {
    id: -t.id,
    prompt: t.prompt,
    answer: t.answer,
    accepted: t.accepted ?? [],
    explanation: t.explanation,
    format: t.format,
    kind: t.kind,
    options: t.options,
    correct_option: t.correct_option,
    list_items: t.list_items,
    revealed_item: null,
    needs_full_name: false,
    image_url: t.image_url,
    topics: [],
    trick: null,
    difficulty: 3,
    source_url: null,
    source_label: null,
    verified: false,
    status: 'active',
    origin: 'manual',
    upload_id: null,
    created_at: '',
    published_at: null,
    lineup: null,
  };
}

export async function teamQuizList(teamId: number | null, userId: string) {
  if (!teamId) return [];
  const admin = createAdminClient();
  const { data: quizzes } = await admin
    .from('team_quizzes')
    .select('id,title,status,created_by,published_at,created_at')
    .eq('team_id', teamId)
    .or(`status.eq.published,and(status.eq.draft,created_by.eq.${userId})`)
    .order('created_at', { ascending: false })
    .limit(30);
  const ids = (quizzes ?? []).map((q) => q.id);
  if (!ids.length) return [];
  const [{ data: qs }, { data: plays }, { data: people }] = await Promise.all([
    admin.from('team_quiz_questions').select('quiz_id').in('quiz_id', ids),
    admin.from('team_quiz_plays').select('quiz_id,score,finished_at').in('quiz_id', ids).eq('user_id', userId),
    admin.from('profiles').select('id,display_name').in('id', (quizzes ?? []).map((q) => q.created_by).filter(Boolean)),
  ]);
  const names = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  return (quizzes ?? []).map((z) => {
    const mine = (plays ?? []).find((p) => p.quiz_id === z.id && p.finished_at);
    return {
      id: z.id,
      title: z.title,
      status: z.status as TeamQuiz['status'],
      author: z.created_by ? names.get(z.created_by) ?? null : null,
      mine: z.created_by === userId,
      questions: (qs ?? []).filter((q) => q.quiz_id === z.id).length,
      myScore: mine ? mine.score : null,
    };
  });
}

export async function getTeamQuiz(id: number) {
  const admin = createAdminClient();
  const [{ data: quiz }, { data: questions }] = await Promise.all([
    admin.from('team_quizzes').select('*').eq('id', id).maybeSingle<TeamQuiz>(),
    admin.from('team_quiz_questions').select('*').eq('quiz_id', id).order('position').order('id'),
  ]);
  return { quiz, questions: (questions ?? []) as TQQ[] };
}

// ───────────────────────── Igranje (jedan pokušaj, sat na serveru) ─────────────────────────

type PlayRow = { quiz_id: number; user_id: string; current_index: number; q_started_at: string | null; answers: { verdict: 'correct' | 'partial' | 'wrong'; points: number; ms: number }[]; score: number; correct: number; finished_at: string | null };

async function loadPlay(quizId: number, userId: string) {
  const { data } = await createAdminClient().from('team_quiz_plays').select('*').eq('quiz_id', quizId).eq('user_id', userId).maybeSingle<PlayRow>();
  return data;
}

/** Svaki igrač dobije pitanja drugim redom i ABC odgovore izmiješane. */
function playerQuestion(questions: Parameters<typeof asQuestion>[0][], quizId: number, userId: string, pos: number) {
  const order = playOrder(questions.length, `tq${quizId}:${userId}`);
  const q = asQuestion(questions[order[pos]]);
  return shuffleOptions(q, `${userId}:${q.id}`);
}

export async function openTeamQuizQuestion(userId: string, teamId: number | null, quizId: number, _index: number): Promise<OpenResult> {
  const admin = createAdminClient();
  const [{ quiz, questions }, existing] = await Promise.all([getTeamQuiz(quizId), loadPlay(quizId, userId)]);
  if (!quiz || !canPlay(quiz, teamId) || !questions.length) return { done: true };
  let play = existing;
  if (!play) {
    await admin.from('team_quiz_plays').upsert({ quiz_id: quizId, user_id: userId }, { onConflict: 'quiz_id,user_id', ignoreDuplicates: true });
    play = await loadPlay(quizId, userId);
  }
  if (!play || play.finished_at || play.current_index >= questions.length) return { done: true };
  const i = play.current_index;
  let started = play.q_started_at;
  if (!started) {
    started = new Date().toISOString();
    await admin.from('team_quiz_plays').update({ q_started_at: started }).eq('quiz_id', quizId).eq('user_id', userId);
  }
  const q = playerQuestion(questions, quizId, userId, i);
  const limitMs = timeLimitMs(q.format);
  return { index: i, total: questions.length, question: hideAnswers(q), limitMs, remainingMs: Math.max(0, limitMs - (Date.now() - new Date(started).getTime())), score: play.score, answers: play.answers };
}

export async function answerTeamQuizQuestion(userId: string, teamId: number | null, quizId: number, index: number, typed: string, slots?: string[]): Promise<AnswerResult | null> {
  const admin = createAdminClient();
  const [{ quiz, questions }, play] = await Promise.all([getTeamQuiz(quizId), loadPlay(quizId, userId)]);
  if (!quiz || !canPlay(quiz, teamId)) return null;
  if (!play || play.finished_at || play.current_index !== index || !play.q_started_at || !questions[index]) return null;
  const q = playerQuestion(questions, quizId, userId, index);
  const limitMs = timeLimitMs(q.format);
  const elapsed = Date.now() - new Date(play.q_started_at).getTime();
  const timedOut = elapsed > limitMs + GRACE_MS;
  // pitanja ekipe ne uče iz odgovora (nisu u bazi pitanja)
  const g = timedOut ? { verdict: 'wrong' as const, byAi: false } : await gradeAnswer(q, typed.slice(0, 600), slots, userId, { learn: false });
  const points = answerPoints(g.verdict, Math.min(elapsed, limitMs), limitMs);
  const finished = index + 1 >= questions.length;
  const { data: updated } = await admin
    .from('team_quiz_plays')
    .update({
      answers: [...play.answers, { verdict: g.verdict, points, ms: Math.min(elapsed, limitMs) }],
      score: play.score + points,
      correct: play.correct + (g.verdict === 'correct' ? 1 : 0),
      current_index: index + 1,
      q_started_at: null,
      finished_at: finished ? new Date().toISOString() : null,
    })
    .eq('quiz_id', quizId)
    .eq('user_id', userId)
    .eq('current_index', index)
    .select('quiz_id');
  if (!updated?.length) return null;
  if (finished) {
    await awardXp(userId, 'team_quiz_play', 20, String(quizId), teamId);
    if (quiz.created_by && quiz.created_by !== userId) await awardXp(quiz.created_by, 'quiz_author', 5, `${quizId}:${userId}`);
  }
  return { verdict: g.verdict, points, score: play.score + points, reason: 'reason' in g ? g.reason : undefined, byAi: g.byAi, listHits: 'listHits' in g ? g.listHits : undefined, question: q, finished, timedOut };
}

// ───────────────────────── AI provjera pri objavi (jedan poziv za cijeli kviz) ─────────────────────────

const CHECK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['n', 'ok', 'note', 'accepted'],
        properties: {
          n: { type: 'integer' },
          ok: { type: 'boolean', description: 'false samo ako je činjenica netočna, odgovor ne odgovara pitanju ili pitanje nema smisla' },
          note: { type: 'string', description: 'kratko na hrvatskom: što ne valja (prazno ako je ok)' },
          accepted: { type: 'array', items: { type: 'string' }, description: 'uobičajene varijante točnog odgovora (prezime, nadimak, bez kvačica)' },
        },
      },
    },
  },
};

/** Provjeri pitanja kviza i dopuni varijante odgovora. Vraća pitanja s problemom. */
export async function checkTeamQuiz(questions: TQQ[]) {
  if (!hasAi() || !questions.length) return [] as { id: number; note: string }[];
  const text = questions
    .map((q, i) => `${i + 1}. [${q.format}${q.image_url ? ', uz sliku' : ''}] ${q.prompt}\nOdgovor: ${q.format === 'ABC' && q.options ? q.options[q.correct_option ?? 0] : q.format === 'Nabrajanje' ? (q.list_items ?? []).map((x) => x.answer).join(', ') : q.answer}`)
    .join('\n\n');
  try {
    const r = await askJson<{ items: { n: number; ok: boolean; note: string; accepted: string[] }[] }>({
      model: MODELS.judge,
      system: 'Provjeravaš pitanja za nogometni kviz koja je napisao član ekipe. Budi strog samo za činjenice: označi pitanje kao neispravno samo ako je činjenica sigurno netočna ili odgovor ne odgovara pitanju. Stil i težinu ne ocjenjuješ. Za pitanja uz sliku ne vidiš sliku – njih ocijeni samo po tekstu.',
      schema: CHECK_SCHEMA,
      maxTokens: 3000,
      content: text,
    });
    const admin = createAdminClient();
    const bad: { id: number; note: string }[] = [];
    for (const it of r.items) {
      const q = questions[it.n - 1];
      if (!q) continue;
      const acc = [...new Set([...(q.accepted ?? []), ...it.accepted.map((a) => a.trim()).filter(Boolean)])].slice(0, 12);
      await admin.from('team_quiz_questions').update({ ai_checked_at: new Date().toISOString(), ai_note: it.ok ? null : it.note || 'AI sumnja u točnost', accepted: q.format === 'Otvoreno' || q.format === 'Slika' ? acc : q.accepted }).eq('id', q.id);
      if (!it.ok) bad.push({ id: q.id, note: it.note || 'AI sumnja u točnost' });
    }
    return bad;
  } catch (e) {
    console.error('Provjera kviza ekipe nije uspjela', e);
    return [];
  }
}

// ───────────────────────── Biblioteka kvizova (ekipa i javni) ─────────────────────────

export type LibraryItem = {
  id: number;
  title: string;
  visibility: 'team' | 'public';
  mine: boolean;
  ownTeam: boolean;
  author: string | null;
  team: string | null;
  questions: number;
  kinds: string[];
  plays: number;
  playsWeek: number;
  likes: number;
  dislikes: number;
  myScore: number | null;
  publishedAt: string;
  lastPlay: string | null;
  archived: boolean;
};

export const ARCHIVE_DAYS = 60;

/** Svi kvizovi koje igrač smije vidjeti: kvizovi njegove ekipe + javni (bez skrivenih). */
export async function libraryList(userId: string, teamId: number | null): Promise<LibraryItem[]> {
  const admin = createAdminClient();
  const filter = teamId ? `team_id.eq.${teamId},and(visibility.eq.public,hidden_reason.is.null)` : 'and(visibility.eq.public,hidden_reason.is.null)';
  const { data: quizzes } = await admin.from('team_quizzes').select('*').eq('status', 'published').or(filter).order('published_at', { ascending: false }).limit(400);
  const list = (quizzes ?? []) as TeamQuiz[];
  if (!list.length) return [];
  const ids = list.map((q) => q.id);
  const [{ data: qs }, { data: plays }, { data: ratings }, { data: people }, { data: teams }] = await Promise.all([
    admin.from('team_quiz_questions').select('quiz_id,kind').in('quiz_id', ids),
    admin.from('team_quiz_plays').select('quiz_id,user_id,score,finished_at').in('quiz_id', ids).not('finished_at', 'is', null),
    admin.from('quiz_ratings').select('quiz_id,value').in('quiz_id', ids),
    admin.from('profiles').select('id,display_name').in('id', list.map((q) => q.created_by).filter(Boolean) as string[]),
    admin.from('teams').select('id,name').in('id', [...new Set(list.map((q) => q.team_id))]),
  ]);
  const pname = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const tname = new Map((teams ?? []).map((t) => [t.id, t.name]));
  const weekAgo = Date.now() - 7 * 86400000;
  const archiveBefore = Date.now() - ARCHIVE_DAYS * 86400000;
  return list.map((z) => {
    const ps = (plays ?? []).filter((p) => p.quiz_id === z.id);
    const rs = (ratings ?? []).filter((r) => r.quiz_id === z.id);
    const last = ps.reduce<string | null>((a, p) => (!a || p.finished_at! > a ? p.finished_at! : a), null);
    const mine = ps.find((p) => p.user_id === userId);
    const published = z.published_at ?? z.created_at;
    return {
      id: z.id,
      title: z.title,
      visibility: z.visibility,
      mine: z.created_by === userId,
      ownTeam: z.team_id === teamId,
      author: z.created_by ? pname.get(z.created_by) ?? null : null,
      team: tname.get(z.team_id) ?? null,
      questions: (qs ?? []).filter((q) => q.quiz_id === z.id).length,
      kinds: [...new Set((qs ?? []).filter((q) => q.quiz_id === z.id).map((q) => q.kind))],
      plays: ps.length,
      playsWeek: ps.filter((p) => new Date(p.finished_at!).getTime() > weekAgo).length,
      likes: rs.filter((r) => r.value > 0).length,
      dislikes: rs.filter((r) => r.value < 0).length,
      myScore: mine ? mine.score : null,
      publishedAt: published,
      lastPlay: last,
      // javni kviz koji 60 dana nitko nije igrao ide u arhivu (i dalje se može naći filtrom)
      archived: z.visibility === 'public' && new Date(published).getTime() < archiveBefore && (!last || new Date(last).getTime() < archiveBefore),
    };
  });
}

/** Ocjena (i prijava) kviza; previše prijava ili loših ocjena automatski skriva javni kviz. */
export async function rateQuiz(userId: string, quizId: number, value: 1 | -1, report = false) {
  const admin = createAdminClient();
  await admin.from('quiz_ratings').upsert({ quiz_id: quizId, user_id: userId, value, reported: report }, { onConflict: 'quiz_id,user_id' });
  const { data: rs } = await admin.from('quiz_ratings').select('value,reported').eq('quiz_id', quizId);
  const reports = (rs ?? []).filter((r) => r.reported).length;
  const likes = (rs ?? []).filter((r) => r.value > 0).length;
  const total = (rs ?? []).length;
  let hidden: string | null = null;
  if (reports >= 3) hidden = `${reports} prijave`;
  else if (total >= 5 && likes / total < 0.3) hidden = 'puno loših ocjena';
  if (hidden) await admin.from('team_quizzes').update({ hidden_reason: hidden }).eq('id', quizId).eq('visibility', 'public').is('hidden_reason', null);
}
