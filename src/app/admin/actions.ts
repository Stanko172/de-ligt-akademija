'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { normalize } from '@/lib/answers';
import { normalizeUsername, requireAdmin, usernameToEmail } from '@/lib/auth';
import { countPdfPages, extractFromPdf, extractFromSlides, parsePptx, type ExtractedQuestion, type Slide } from '@/lib/extract';
import { recordFeedback } from '@/lib/learning';
import { rateQuestions } from '@/lib/quality';
import { aiEditQuestion, processOpenFlags, restorePrevious } from '@/lib/rewrite';
import { approveProposal, rejectProposal } from '@/lib/proposals';
import { createAdminClient } from '@/lib/supabase/admin';
import { isKind } from '@/lib/kinds';
import { FORMATS, TOPICS } from '@/lib/topics';

export type ActionState = { error?: string; ok?: string } | undefined;

function tempPassword() {
  const words = ['derbi', 'korner', 'penal', 'volej', 'libero', 'golman', 'stoper', 'ofsajd', 'kopacka', 'tribina'];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = Math.floor(1000 + Math.random() * 9000);
  return `${w}-${n}`;
}

// ───────────────────────── Članovi ─────────────────────────

export async function createMember(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const name = String(form.get('name') ?? '').trim();
  const username = normalizeUsername(String(form.get('username') ?? ''));
  const password = String(form.get('password') ?? '').trim() || tempPassword();
  if (!name || username.length < 2) return { error: 'Upiši ime i korisničko ime (barem 2 znaka, bez razmaka).' };
  if (password.length < 8) return { error: 'Privremena lozinka mora imati barem 8 znakova.' };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email: usernameToEmail(username), password, email_confirm: true });
  if (error || !data.user) return { error: error?.message.includes('already') ? 'To korisničko ime je zauzeto.' : `Nije uspjelo: ${error?.message}` };
  const { error: pErr } = await admin.from('profiles').insert({ id: data.user.id, username, display_name: name, role: 'member', must_change_password: true, team_id: me.profile.team_id, team_role: 'member' });
  if (pErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: `Nije uspjelo: ${pErr.message}` };
  }
  revalidatePath('/admin/clanovi');
  return { ok: `Dodan ${name}. Korisničko ime: ${username} · privremena lozinka: ${password}` };
}

export async function resetPassword(userId: string): Promise<{ password: string }> {
  await requireAdmin();
  const admin = createAdminClient();
  const password = tempPassword();
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) throw new Error(error.message);
  await admin.from('profiles').update({ must_change_password: true }).eq('id', userId);
  revalidatePath('/admin/clanovi');
  return { password };
}

export async function updateMember(form: FormData) {
  const me = await requireAdmin();
  const id = String(form.get('id'));
  const focus = form.getAll('focus').map(String).filter((t) => (TOPICS as readonly string[]).includes(t));
  const role = form.get('role') === 'admin' ? 'admin' : 'member';
  const display_name = String(form.get('display_name') ?? '').trim();
  // admin ne može sam sebi maknuti admin prava
  const update: Record<string, unknown> = { focus_topics: focus };
  if (display_name) update.display_name = display_name;
  if (id !== me.profile.id) update.role = role;
  await createAdminClient().from('profiles').update(update).eq('id', id);
  revalidatePath('/admin/clanovi');
}

// ───────────────────────── Pitanja ─────────────────────────

function lines(v: FormDataEntryValue | null) {
  return String(v ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function csv(v: FormDataEntryValue | null) {
  return String(v ?? '')
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean);
}

export async function saveQuestion(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const id = form.get('id') ? Number(form.get('id')) : null;
  const format = String(form.get('format') ?? 'Otvoreno');
  const prompt = String(form.get('prompt') ?? '').trim();
  const answer = String(form.get('answer') ?? '').trim();
  if (!prompt || !answer) return { error: 'Pitanje i odgovor su obavezni.' };
  if (!(FORMATS as readonly string[]).includes(format)) return { error: 'Nepoznat format.' };

  const options = lines(form.get('options'));
  const listItems = lines(form.get('list_items')).map((l) => {
    const [a, rest] = l.split('|');
    return { answer: a.trim(), accepted: csv(rest ?? '') };
  });
  const status = String(form.get('status') ?? 'active');
  const row = {
    prompt,
    answer,
    accepted: csv(form.get('accepted')).filter((a) => normalize(a) !== normalize(answer)),
    explanation: String(form.get('explanation') ?? '').trim() || null,
    format,
    options: format === 'ABC' && options.length ? options : null,
    correct_option: format === 'ABC' && form.get('correct_option') !== '' ? Number(form.get('correct_option')) : null,
    list_items: listItems.length ? listItems : null,
    revealed_item: String(form.get('revealed_item') ?? '').trim() || null,
    needs_full_name: form.get('needs_full_name') === 'on',
    image_url: String(form.get('image_url') ?? '').trim() || null,
    topics: form.getAll('topics').map(String).filter((t) => (TOPICS as readonly string[]).includes(t)),
    trick: String(form.get('trick') ?? '').trim() || null,
    difficulty: Math.min(5, Math.max(1, Number(form.get('difficulty') ?? 3))),
    source_url: String(form.get('source_url') ?? '').trim() || null,
    source_label: String(form.get('source_label') ?? '').trim() || null,
    verified: form.get('verified') === 'on',
    status,
    // prazno = baza sama pogodi vrstu (okidač questions_set_kind)
    kind: isKind(form.get('kind')) ? String(form.get('kind')) : null,
  };

  if (id) {
    const { data: prev } = await me.supabase.from('questions').select('status,published_at,prompt,answer,quality').eq('id', id).single();
    const published_at = status === 'active' && !prev?.published_at ? new Date().toISOString() : prev?.published_at;
    // Ponovna AI provjera samo kad se promijenio sadržaj pitanja
    const changed = !prev?.quality || prev.prompt !== prompt || prev.answer !== answer;
    const quality = changed ? (await rateQuestions([row]))[0] ?? prev?.quality ?? null : prev?.quality;
    const { error } = await me.supabase.from('questions').update({ ...row, published_at, quality }).eq('id', id);
    if (error) return { error: error.message };
    if (prev && (prev.prompt !== prompt || prev.answer !== answer)) {
      await recordFeedback({ source: 'admin_edit', questionId: id, userId: me.profile.id, before: { prompt: prev.prompt, answer: prev.answer, format }, after: { prompt, answer, format } });
    }
    // Admin je pregledao i ispravio pitanje koje je bilo prijavljeno: prijave su riješene
    if (prev?.status === 'flagged' && status !== 'flagged') {
      await me.supabase.from('question_flags').update({ resolved_at: new Date().toISOString() }).eq('question_id', id).is('resolved_at', null);
      revalidatePath('/admin/prijave');
    }
  } else {
    const [quality] = await rateQuestions([row]);
    const { error } = await me.supabase.from('questions').insert({
      ...row,
      quality,
      origin: 'manual',
      created_by: me.profile.id,
      published_at: status === 'active' ? new Date().toISOString() : null,
    });
    if (error) return { error: error.message };
  }
  revalidatePath('/admin/pitanja');
  const back = String(form.get('back') ?? '');
  if (back) redirect(back);
  return { ok: 'Spremljeno.' };
}

export async function setQuestionStatus(id: number, status: 'draft' | 'active' | 'archived' | 'flagged') {
  const me = await requireAdmin();
  const patch: Record<string, unknown> = { status };
  if (status === 'active') patch.published_at = new Date().toISOString();
  await me.supabase.from('questions').update(patch).eq('id', id);
  revalidatePath('/admin/pitanja');
  revalidatePath('/admin/prezentacija');
}

export async function deleteDraft(id: number) {
  const me = await requireAdmin();
  await me.supabase.from('questions').delete().eq('id', id).eq('status', 'draft');
  revalidatePath('/admin/prezentacija');
}

// ───────────────────────── Prezentacija ─────────────────────────

export async function startUpload(input: { path: string; kind: 'pptx' | 'pdf'; quiz_date: string; venue: string }) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  const { data: file, error } = await admin.storage.from('prezentacije').download(input.path);
  if (error || !file) throw new Error('Ne mogu pročitati datoteku: ' + error?.message);
  const buf = await file.arrayBuffer();

  let slides: Slide[] | null = null;
  let count = 1;
  if (input.kind === 'pptx') {
    const parsed = await parsePptx(buf);
    // slike sa slajdova → javni bucket "slike" (za pitanja tipa Slika)
    const urlByPath = new Map<string, string>();
    for (const m of parsed.media) {
      if (urlByPath.has(m.path)) continue;
      const key = `upload/${Date.now()}-${m.slide}-${m.path.split('/').pop()}`;
      const { error: upErr } = await admin.storage.from('slike').upload(key, m.data, { contentType: `image/${m.ext === 'jpg' ? 'jpeg' : m.ext}` });
      if (!upErr) urlByPath.set(m.path, admin.storage.from('slike').getPublicUrl(key).data.publicUrl);
    }
    slides = parsed.slides.map((s) => ({ ...s, images: s.images.map((p) => urlByPath.get(p)).filter((u): u is string => !!u) }));
    count = slides.length;
  } else {
    count = countPdfPages(buf);
  }

  const { data: up, error: insErr } = await admin
    .from('uploads')
    .insert({
      quiz_date: input.quiz_date || null,
      venue: input.venue || null,
      file_path: input.path,
      file_kind: input.kind,
      slides,
      status: 'extracting',
      created_by: me.profile.id,
    })
    .select('id')
    .single();
  if (insErr || !up) throw new Error(insErr?.message ?? 'Upload nije spremljen');
  return { id: up.id as number, count };
}

/** Izvuci pitanja za raspon slajdova; vraća koliko ih je dodano kao nacrt. */
export async function extractBatch(uploadId: number, from: number, to: number) {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: up } = await admin.from('uploads').select('*').eq('id', uploadId).single();
  if (!up) throw new Error('Nema uploada');

  let found: ExtractedQuestion[];
  let slides: Slide[] = [];
  try {
    if (up.file_kind === 'pptx') {
      slides = up.slides as Slide[];
      found = await extractFromSlides(slides, from, to);
    } else {
      const { data: file } = await admin.storage.from('prezentacije').download(up.file_path);
      const b64 = Buffer.from(await file!.arrayBuffer()).toString('base64');
      found = await extractFromPdf(b64, from, to);
    }
  } catch (e) {
    await admin.from('uploads').update({ status: 'failed', error: String(e) }).eq('id', uploadId);
    throw new Error('AI nije uspio pročitati ovaj dio prezentacije.');
  }

  // Pitanja s odigranog kviza ne idu u trening: AI generator ih koristi kao primjere stila i tema
  const rows = found.map((q) => ({ upload_id: uploadId, prompt: q.prompt, answer: q.answer, format: q.format, topics: q.topics }));
  if (rows.length) {
    const { error } = await admin.from('reference_questions').insert(rows);
    if (error) throw new Error(error.message);
  }
  return { added: rows.length };
}

export async function finishExtraction(uploadId: number) {
  await requireAdmin();
  await createAdminClient().from('uploads').update({ status: 'done' }).eq('id', uploadId);
}

export async function publishUpload(uploadId: number) {
  const me = await requireAdmin();
  await me.supabase
    .from('questions')
    .update({ status: 'active', published_at: new Date().toISOString() })
    .eq('upload_id', uploadId)
    .eq('status', 'draft');
  await me.supabase.from('uploads').update({ status: 'done' }).eq('id', uploadId);
  revalidatePath('/admin/prezentacija');
  redirect(`/admin/prezentacija?gotovo=${uploadId}`);
}

export async function deleteReference(id: number) {
  const me = await requireAdmin();
  await me.supabase.from('reference_questions').delete().eq('id', id);
  revalidatePath('/admin/prezentacija');
}

// ───────────────────────── Prijave ─────────────────────────

/** Admin je pogledao što je AI napravio i slaže se: prijava nestaje s popisa. */
export async function markFlagsReviewed(questionId: number) {
  const me = await requireAdmin();
  await me.supabase.from('question_flags').update({ reviewed_at: new Date().toISOString() }).eq('question_id', questionId).not('ai_action', 'is', null).is('reviewed_at', null);
  revalidatePath('/admin/prijave');
}

/** Admin zatvara prijave: pitanje se vraća u trening ili ide u arhivu. */
export async function resolveFlags(questionId: number, action: 'restore' | 'archive') {
  const me = await requireAdmin();
  if (action === 'archive') await rememberRemoval(questionId, me.profile.id, 'Admin je arhivirao prijavljeno pitanje');
  const patch: Record<string, unknown> = { status: action === 'restore' ? 'active' : 'archived' };
  await me.supabase.from('questions').update(patch).eq('id', questionId);
  await me.supabase.from('question_flags').update({ resolved_at: new Date().toISOString() }).eq('question_id', questionId).is('resolved_at', null);
  revalidatePath('/admin/prijave');
  revalidatePath('/admin');
}

// ───────────────────────── Akcije nad pitanjem (generator, prijave) ─────────────────────────

function revalidateQuestionViews() {
  revalidatePath('/admin/generator', 'layout');
  revalidatePath('/admin/prijave');
  revalidatePath('/admin/pitanja');
}

/** Admin piše AI-ju što promijeniti. Nacrt se izmijeni odmah; za aktivno pitanje AI napravi prijedlog koji admin odobri. */
export async function aiRewriteQuestion(id: number, instruction: string): Promise<{ action: string; note: string; proposed?: boolean } | { error: string }> {
  const me = await requireAdmin();
  const text = instruction.trim();
  if (!text) return { error: 'Napiši što AI treba promijeniti.' };
  try {
    const r = await aiEditQuestion(id, `- Admin: ${text.slice(0, 1000)}`);
    await recordFeedback({ source: 'admin_ai', questionId: id, userId: me.profile.id, note: text.slice(0, 1000), before: r.before, after: r.after, aiAction: `${r.action}: ${r.note}` });
    revalidateQuestionViews();
    return { action: r.action, note: r.note, proposed: r.proposed };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'AI nije uspio.' };
  }
}

/** Admin odobri AI prijedlog izmjene aktivnog pitanja. */
export async function approveAiProposal(id: number) {
  await requireAdmin();
  await approveProposal(id);
  revalidateQuestionViews();
}

/** Admin odbije AI prijedlog: pitanje ostaje kakvo jest. */
export async function rejectAiProposal(id: number) {
  await requireAdmin();
  await rejectProposal(id);
  revalidateQuestionViews();
}

export async function restoreQuestionVersion(id: number) {
  await requireAdmin();
  await restorePrevious(id);
  revalidateQuestionViews();
}

/** Kad admin makne ili izbriše pitanje, i to je pouka: takva pitanja ne trebaju. */
async function rememberRemoval(id: number, userId: string, note: string) {
  const { data: q } = await createAdminClient().from('questions').select('prompt,answer,format').eq('id', id).maybeSingle();
  if (q) await recordFeedback({ source: 'admin_remove', questionId: id, userId, note, before: q });
}

/** Admin se ne slaže s AI ocjenom (npr. "preteško"): oznaka nestaje, pitanje ide u trening, a AI to zapamti kao pouku. */
export async function approveQuality(id: number, why?: string) {
  const me = await requireAdmin();
  const admin = createAdminClient();
  const { data: q } = await admin.from('questions').select('prompt,answer,format,status,quality').eq('id', id).maybeSingle();
  if (!q) return;
  const was = (q.quality as { verdict?: string; note?: string } | null) ?? null;
  await admin
    .from('questions')
    .update({ quality: { verdict: 'ok', note: 'Admin: dobro je.', checked_at: new Date().toISOString() }, ...(q.status === 'draft' || q.status === 'flagged' ? { status: 'active', published_at: new Date().toISOString() } : {}) })
    .eq('id', id);
  if (was?.verdict && was.verdict !== 'ok') {
    await recordFeedback({
      source: 'admin_edit',
      questionId: id,
      userId: me.profile.id,
      reason: was.verdict,
      note: `Admin se ne slaže s AI ocjenom "${was.verdict}" – pitanje je dobro kakvo jest.${why?.trim() ? ` Zašto: ${why.trim().slice(0, 500)}` : ''} (AI je napisao: ${was.note ?? '–'})`,
      before: { prompt: q.prompt, answer: q.answer, format: q.format },
    });
  }
  revalidateQuestionViews();
}

export async function deleteQuestion(id: number) {
  const me = await requireAdmin();
  await rememberRemoval(id, me.profile.id, 'Admin je izbrisao pitanje');
  await me.supabase.from('questions').delete().eq('id', id);
  revalidateQuestionViews();
}

export async function setStatusFromList(id: number, status: 'active' | 'draft' | 'archived') {
  const me = await requireAdmin();
  if (status === 'archived') await rememberRemoval(id, me.profile.id, 'Admin je maknuo pitanje iz treninga');
  await setQuestionStatus(id, status);
  revalidateQuestionViews();
}

/** Admin ručno šalje otvorene prijave AI-ju (npr. kad je automatska obrada pala). */
export async function sendFlagsToAi(questionId: number): Promise<{ ok: boolean }> {
  await requireAdmin();
  const r = await processOpenFlags(questionId);
  revalidateQuestionViews();
  return { ok: !!r };
}

// ───────────────────────── Ekipe ─────────────────────────

export async function setTeamStatus(id: number, status: 'active' | 'rejected' | 'pending') {
  await requireAdmin();
  await createAdminClient().from('teams').update({ status }).eq('id', id);
  revalidatePath('/admin/ekipe');
  revalidatePath('/admin');
}

// ───────────────────────── Zadaci za igru 60 sekundi ─────────────────────────

export async function addTask(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const prompt = String(form.get('prompt') ?? '').trim().slice(0, 200);
  const example = String(form.get('example') ?? '').trim().slice(0, 80) || null;
  if (prompt.length < 8) return { error: 'Upiši zadatak.' };
  await createAdminClient().from('game_tasks').insert({ prompt, example, difficulty: Math.min(5, Math.max(1, Number(form.get('difficulty') ?? 3))) });
  revalidatePath('/admin/zadaci');
  return { ok: 'Zadatak dodan.' };
}

export async function setTaskStatus(id: number, status: 'active' | 'archived') {
  await requireAdmin();
  await createAdminClient().from('game_tasks').update({ status }).eq('id', id);
  revalidatePath('/admin/zadaci');
}

/** AI predloži nove zadatke (jedan poziv); dodaju se kao skice – u igru idu tek kad ih objaviš. */
export async function generateTasks(): Promise<ActionState> {
  await requireAdmin();
  const { askJson, MODELS } = await import('@/lib/ai');
  const admin = createAdminClient();
  const { data: existing } = await admin.from('game_tasks').select('prompt');
  try {
    const r = await askJson<{ tasks: { prompt: string; example: string; difficulty: number }[] }>({
      model: MODELS.extract,
      system: 'Smišljaš zadatke za nogometnu igru "60 sekundi": igrač u 60 sekundi nabraja što više pojmova koji ispunjavaju uvjet. Ekipa je iz Hrvatske/BiH i voli europski nogomet 1990.–danas.',
      schema: {
        type: 'object', additionalProperties: false, required: ['tasks'],
        properties: { tasks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['prompt', 'example', 'difficulty'], properties: { prompt: { type: 'string' }, example: { type: 'string' }, difficulty: { type: 'integer' } } } } },
      },
      maxTokens: 4000,
      content: `Napiši 10 novih zadataka na hrvatskom. Pravila:
- Svaki zadatak mora imati barem 10 točnih odgovora i jasan, provjerljiv uvjet (bez "najbolji", "poznati" i sl.).
- Mješavina: klubovi, igrači, treneri, reprezentacije, stadioni, gradovi; lakši i teži.
- "example" = jedan točan primjer u obliku "npr. …".
- "difficulty" 1–5.
Ne ponavljaj ove postojeće:\n${(existing ?? []).map((t) => `- ${t.prompt}`).join('\n')}`,
    });
    const rows = r.tasks.filter((t) => t.prompt.trim().length > 8).map((t) => ({ prompt: t.prompt.trim(), example: t.example.trim() || null, difficulty: Math.min(5, Math.max(1, t.difficulty || 3)), status: 'draft', source: 'ai' }));
    if (rows.length) await admin.from('game_tasks').insert(rows);
    revalidatePath('/admin/zadaci');
    return { ok: `AI je predložio ${rows.length} zadataka – pregledaj ih i objavi.` };
  } catch (e) {
    return { error: `AI nije uspio: ${e instanceof Error ? e.message : 'greška'}` };
  }
}

export async function restoreQuiz(id: number, archive: boolean) {
  await requireAdmin();
  await createAdminClient().from('team_quizzes').update(archive ? { status: 'archived' } : { hidden_reason: null }).eq('id', id);
  revalidatePath('/admin/ekipe');
}
