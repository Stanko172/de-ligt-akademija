'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { normalize } from '@/lib/answers';
import { normalizeUsername, requireAdmin, usernameToEmail } from '@/lib/auth';
import { countPdfPages, extractFromPdf, extractFromSlides, parsePptx, type ExtractedQuestion, type Slide } from '@/lib/extract';
import { rateQuestions } from '@/lib/quality';
import { createAdminClient } from '@/lib/supabase/admin';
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
  await requireAdmin();
  const name = String(form.get('name') ?? '').trim();
  const username = normalizeUsername(String(form.get('username') ?? ''));
  const password = String(form.get('password') ?? '').trim() || tempPassword();
  if (!name || username.length < 2) return { error: 'Upiši ime i korisničko ime (barem 2 znaka, bez razmaka).' };
  if (password.length < 8) return { error: 'Privremena lozinka mora imati barem 8 znakova.' };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email: usernameToEmail(username), password, email_confirm: true });
  if (error || !data.user) return { error: error?.message.includes('already') ? 'To korisničko ime je zauzeto.' : `Nije uspjelo: ${error?.message}` };
  const { error: pErr } = await admin.from('profiles').insert({ id: data.user.id, username, display_name: name, role: 'member', must_change_password: true });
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

// ───────────────────────── Kviz ─────────────────────────

export async function createQuiz(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const date = String(form.get('date') ?? '');
  const time = String(form.get('time') ?? '20:00');
  const venue = String(form.get('venue') ?? '').trim();
  const note = String(form.get('note') ?? '').trim();
  if (!date || !venue) return { error: 'Upiši datum i lokal.' };
  // vrijeme je lokalno (Europe/Sarajevo)
  const startsAt = zonedToUtc(`${date}T${time}:00`, 'Europe/Sarajevo');
  const { error } = await me.supabase.from('quizzes').insert({ starts_at: startsAt.toISOString(), venue, note: note || null, created_by: me.profile.id });
  if (error) return { error: error.message };
  revalidatePath('/admin/kviz');
  revalidatePath('/kviz');
  revalidatePath('/');
  return { ok: 'Kviz je zakazan. Ekipa ga vidi na kartici Kviz.' };
}

export async function deleteQuiz(id: number) {
  const me = await requireAdmin();
  await me.supabase.from('quizzes').delete().eq('id', id);
  revalidatePath('/admin/kviz');
  revalidatePath('/kviz');
}

function zonedToUtc(local: string, tz: string) {
  const guess = new Date(local + 'Z');
  const inTz = new Date(guess.toLocaleString('en-US', { timeZone: tz }));
  const inUtc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() - (inTz.getTime() - inUtc.getTime()));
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
  };

  if (id) {
    const { data: prev } = await me.supabase.from('questions').select('status,published_at,prompt,answer,quality').eq('id', id).single();
    const published_at = status === 'active' && !prev?.published_at ? new Date().toISOString() : prev?.published_at;
    // Ponovna AI provjera samo kad se promijenio sadržaj pitanja
    const changed = !prev?.quality || prev.prompt !== prompt || prev.answer !== answer;
    const quality = changed ? (await rateQuestions([row]))[0] ?? prev?.quality ?? null : prev?.quality;
    const { error } = await me.supabase.from('questions').update({ ...row, published_at, quality }).eq('id', id);
    if (error) return { error: error.message };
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

  const rows = found.map((q) => {
    const slide = slides.find((s) => s.n === q.slide);
    return {
      prompt: q.prompt,
      answer: q.answer,
      accepted: q.accepted.filter((a) => normalize(a) !== normalize(q.answer)),
      explanation: q.explanation || null,
      format: q.format,
      options: q.format === 'ABC' && q.options.length ? q.options : null,
      correct_option: q.format === 'ABC' && q.correct_option >= 0 ? q.correct_option : null,
      list_items: q.list_items.length ? q.list_items : null,
      revealed_item: q.revealed_item || null,
      needs_full_name: q.needs_full_name,
      image_url: q.format === 'Slika' || q.format === 'Postava' ? slide?.images[0] ?? null : null,
      topics: q.topics,
      trick: q.trick || null,
      difficulty: Math.min(5, Math.max(1, q.difficulty)),
      source_label: up.venue ? `Kviz ${up.venue}${up.quiz_date ? `, ${up.quiz_date}` : ''}` : 'Kviz',
      status: 'draft',
      origin: 'upload',
      upload_id: uploadId,
    };
  });
  // AI provjera po profilu ekipe: admin vidi ocjenu prije objave
  const ratings = await rateQuestions(rows);
  rows.forEach((r, i) => Object.assign(r, { quality: ratings[i] }));
  if (rows.length) {
    const { error } = await admin.from('questions').insert(rows);
    if (error) throw new Error(error.message);
  }
  return { added: rows.length };
}

export async function finishExtraction(uploadId: number) {
  await requireAdmin();
  await createAdminClient().from('uploads').update({ status: 'review' }).eq('id', uploadId);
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

// ───────────────────────── AI provjera kvalitete ─────────────────────────

/** Ocijeni do 20 aktivnih pitanja koja još nemaju AI ocjenu. Vraća koliko ih je ostalo. */
export async function rateUnrated(): Promise<{ rated: number; left: number; error?: string }> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('questions')
    .select('id,prompt,answer,format,explanation')
    .in('status', ['active', 'draft'])
    .is('quality', null)
    .order('id')
    .limit(20);
  const qs = data ?? [];
  const ratings = await rateQuestions(qs);
  let rated = 0;
  for (let i = 0; i < qs.length; i++) {
    if (!ratings[i]) continue;
    await admin.from('questions').update({ quality: ratings[i] }).eq('id', qs[i].id);
    rated++;
  }
  const { count } = await admin.from('questions').select('id', { count: 'exact', head: true }).in('status', ['active', 'draft']).is('quality', null);
  revalidatePath('/admin/pitanja');
  if (qs.length && !rated) return { rated, left: count ?? 0, error: 'AI nije odgovorio. Provjeri Anthropic API ključ i stanje kredita (Plans & Billing).' };
  return { rated, left: count ?? 0 };
}

// ───────────────────────── Prijave ─────────────────────────

/** Admin zatvara prijave: pitanje se vraća u trening ili ide u arhivu. */
export async function resolveFlags(questionId: number, action: 'restore' | 'archive') {
  const me = await requireAdmin();
  const patch: Record<string, unknown> = { status: action === 'restore' ? 'active' : 'archived' };
  await me.supabase.from('questions').update(patch).eq('id', questionId);
  await me.supabase.from('question_flags').update({ resolved_at: new Date().toISOString() }).eq('question_id', questionId).is('resolved_at', null);
  revalidatePath('/admin/prijave');
  revalidatePath('/admin');
}

// ───────────────────────── AI odluke ─────────────────────────

export async function overrideJudgement(id: number, verdict: 'correct' | 'wrong') {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: j } = await admin.from('ai_judgements').select('*').eq('id', id).single();
  if (!j) return;
  await admin.from('ai_judgements').update({ admin_override: verdict }).eq('id', id);
  const { data: q } = await admin.from('questions').select('accepted').eq('id', j.question_id).single();
  if (q) {
    const n = normalize(j.typed);
    const has = (q.accepted as string[]).some((a) => normalize(a) === n);
    if (verdict === 'correct' && !has) await admin.from('questions').update({ accepted: [...q.accepted, j.typed] }).eq('id', j.question_id);
    if (verdict === 'wrong' && has) await admin.from('questions').update({ accepted: (q.accepted as string[]).filter((a) => normalize(a) !== n) }).eq('id', j.question_id);
  }
  revalidatePath('/admin/odluke');
}
