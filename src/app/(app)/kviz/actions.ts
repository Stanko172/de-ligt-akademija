'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import sharp from 'sharp';
import { normalize } from '@/lib/answers';
import { requireMember } from '@/lib/auth';
import { hideAnswerInImage } from '@/lib/images';
import { isKind } from '@/lib/kinds';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkTeamQuiz, getTeamQuiz, rateQuiz as rateQuizLib, MAX_QUESTIONS, TEAM_QUIZ_FORMATS, WEEKLY_PUBLISH_LIMIT } from '@/lib/team-quiz';

export type QState = { error?: string; ok?: string } | undefined;

export async function createTeamQuiz(form: FormData) {
  const { profile } = await requireMember();
  if (!profile.team_id) redirect('/ekipa');
  const title = String(form.get('title') ?? '').trim().slice(0, 80);
  if (title.length < 2) redirect('/kviz/novi?greska=naslov');
  const visibility = form.get('visibility') === 'public' ? 'public' : 'team';
  const { data } = await createAdminClient().from('team_quizzes').insert({ team_id: profile.team_id, title, created_by: profile.id, visibility }).select('id').single();
  redirect(`/kviz/novi/${data!.id}`);
}

async function myDraft(quizId: number) {
  const { profile } = await requireMember();
  const { quiz, questions } = await getTeamQuiz(quizId);
  if (!quiz || quiz.created_by !== profile.id || quiz.status !== 'draft') return null;
  return { profile, quiz, questions };
}

const csv = (v: FormDataEntryValue | null) => String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export async function addQuestion(quizId: number, _: QState, form: FormData): Promise<QState> {
  const ctx = await myDraft(quizId);
  if (!ctx) return { error: 'Kviz se više ne može uređivati.' };
  if (ctx.questions.length >= MAX_QUESTIONS) return { error: `Kviz može imati najviše ${MAX_QUESTIONS} pitanja.` };
  const format = String(form.get('format') ?? 'Otvoreno');
  const kind = String(form.get('kind') ?? '');
  const prompt = String(form.get('prompt') ?? '').trim().slice(0, 600);
  if (!(TEAM_QUIZ_FORMATS as readonly string[]).includes(format)) return { error: 'Nepoznat format.' };
  if (!isKind(kind)) return { error: 'Odaberi vrstu pitanja (npr. Karijera, Grb).' };
  if (prompt.length < 5) return { error: 'Upiši pitanje.' };

  const row: Record<string, unknown> = { quiz_id: quizId, position: ctx.questions.length, format, kind, prompt, explanation: String(form.get('explanation') ?? '').trim().slice(0, 400) || null };

  if (format === 'ABC') {
    const options = ['a', 'b', 'c', 'd'].map((k) => String(form.get(`opt_${k}`) ?? '').trim()).filter(Boolean);
    const correct = Number(form.get('correct') ?? -1);
    if (options.length < 2 || !(correct >= 0 && correct < options.length)) return { error: 'ABC: upiši barem 2 opcije i označi točnu.' };
    row.options = options.map((o, i) => `${'ABCD'[i]}) ${o}`);
    row.correct_option = correct;
    row.answer = options[correct];
  } else if (format === 'Nabrajanje') {
    const items = String(form.get('items') ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 12);
    if (items.length < 2) return { error: 'Nabrajanje: upiši barem 2 stavke, svaku u svoj red.' };
    row.list_items = items.map((l) => {
      const [a, rest] = l.split('|');
      return { answer: a.trim(), accepted: csv(rest ?? '') };
    });
    row.answer = items.map((l) => l.split('|')[0].trim()).join(', ');
  } else {
    const answer = String(form.get('answer') ?? '').trim().slice(0, 120);
    if (!answer) return { error: 'Upiši točan odgovor.' };
    row.answer = answer;
    row.accepted = csv(form.get('accepted')).filter((a) => normalize(a) !== normalize(answer)).slice(0, 10);
  }

  if (format === 'Slika') {
    // zacrnjivanje koristi AI na slici: najviše 15 slika dnevno po članu
    const since = new Date(Date.now() - 86400000).toISOString();
    const { data: mineQuizzes } = await createAdminClient().from('team_quizzes').select('id').eq('created_by', ctx.profile.id);
    const { count: imgs } = await createAdminClient().from('team_quiz_questions').select('id', { count: 'exact', head: true }).in('quiz_id', (mineQuizzes ?? []).map((q) => q.id)).not('image_url', 'is', null).gte('created_at', since);
    if ((imgs ?? 0) >= 15) return { error: 'Danas si dodao najviše slika (15). Nastavi sutra ili dodaj pitanje bez slike.' };
    const file = form.get('image');
    if (!(file instanceof File) || !file.size) return { error: 'Dodaj sliku (screenshot ili grb).' };
    if (file.size > 7 * 1024 * 1024) return { error: 'Slika je prevelika (najviše 7 MB).' };
    let png: Buffer;
    try {
      png = await sharp(Buffer.from(await file.arrayBuffer())).rotate().flatten({ background: '#ffffff' }).resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    } catch {
      return { error: 'To nije slika koju možemo otvoriti (probaj PNG ili JPG).' };
    }
    const admin = createAdminClient();
    const path = `ekipa/${ctx.quiz.team_id}/${quizId}-${Date.now()}.png`;
    const { error } = await admin.storage.from('slike').upload(path, png, { contentType: 'image/png', upsert: true });
    if (error) return { error: 'Slika se nije spremila. Probaj ponovno.' };
    let url = admin.storage.from('slike').getPublicUrl(path).data.publicUrl;
    // ime na slici se zacrni samo (isti alat kao za grbove)
    if (form.get('mask') !== 'off') {
      const hide = String(form.get('hide') ?? '').trim() || String(row.answer);
      try {
        const r = await hideAnswerInImage(url, hide, `ekipa-${quizId}`);
        if ('rejected' in r) return { error: `Ime se na slici ne da sakriti (${r.rejected}). Probaj izrezati sliku tako da ime ne zauzima puno mjesta.` };
        url = r.url;
      } catch {
        return { error: 'Zacrnjivanje nije uspjelo. Probaj ponovno ili isključi zacrnjivanje.' };
      }
    }
    row.image_url = url;
  }

  const { error } = await createAdminClient().from('team_quiz_questions').insert(row);
  if (error) return { error: 'Pitanje se nije spremilo.' };
  revalidatePath(`/kviz/novi/${quizId}`);
  return { ok: 'Dodano.' };
}

export async function deleteQuestion(quizId: number, questionId: number) {
  const ctx = await myDraft(quizId);
  if (!ctx) return;
  await createAdminClient().from('team_quiz_questions').delete().eq('id', questionId).eq('quiz_id', quizId);
  revalidatePath(`/kviz/novi/${quizId}`);
}

export async function deleteQuiz(quizId: number) {
  const ctx = await myDraft(quizId);
  if (!ctx) return;
  await createAdminClient().from('team_quizzes').delete().eq('id', quizId);
  redirect('/kviz');
}

export async function publishQuiz(quizId: number, force: boolean, _: QState): Promise<QState> {
  const ctx = await myDraft(quizId);
  if (!ctx) return { error: 'Kviz se više ne može objaviti.' };
  if (ctx.questions.length < 3) return { error: 'Kviz treba barem 3 pitanja.' };
  const admin = createAdminClient();
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const { count } = await admin.from('team_quizzes').select('id', { count: 'exact', head: true }).eq('team_id', ctx.quiz.team_id).eq('status', 'published').gte('published_at', since);
  if ((count ?? 0) >= WEEKLY_PUBLISH_LIMIT) return { error: `Ekipa je ovaj tjedan već objavila ${WEEKLY_PUBLISH_LIMIT} kviza. Novi može za par dana.` };
  if (!force) {
    // AI provjera samo za pitanja koja još nisu provjerena (ponovni klik ne troši ništa)
    const unchecked = ctx.questions.filter((q) => !q.ai_checked_at);
    const bad = unchecked.length ? await checkTeamQuiz(unchecked) : [];
    const stillBad = ctx.questions.filter((q) => q.ai_note && !unchecked.includes(q));
    revalidatePath(`/kviz/novi/${quizId}`);
    const n = bad.length + stillBad.length;
    if (n) return { error: `AI sumnja u ${n} ${n === 1 ? 'pitanje' : 'pitanja'} (označeno ispod). Ispravi ili objavi svejedno.` };
  }
  await admin.from('team_quizzes').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', quizId);
  redirect(`/kviz/ekipa/${quizId}`);
}

export async function setVisibility(quizId: number, visibility: 'team' | 'public') {
  const ctx = await myDraft(quizId);
  if (!ctx) return;
  await createAdminClient().from('team_quizzes').update({ visibility }).eq('id', quizId);
  revalidatePath(`/kviz/novi/${quizId}`);
}

/** 👍/👎 (i prijava) – samo tko je odigrao kviz, i ne autor. */
export async function rateQuiz(quizId: number, value: 1 | -1, report: boolean) {
  const { profile } = await requireMember();
  const { quiz } = await getTeamQuiz(quizId);
  if (!quiz || quiz.created_by === profile.id) return;
  const { data: played } = await createAdminClient().from('team_quiz_plays').select('quiz_id').eq('quiz_id', quizId).eq('user_id', profile.id).not('finished_at', 'is', null).maybeSingle();
  if (!played && !report) return;
  await rateQuizLib(profile.id, quizId, value, report);
  if (value > 0 && quiz.created_by) {
    const { awardXp } = await import('@/lib/xp-server');
    await awardXp(quiz.created_by, 'quiz_like', 3, `${quizId}:${profile.id}`);
  }
  revalidatePath(`/kviz/ekipa/${quizId}`);
}
