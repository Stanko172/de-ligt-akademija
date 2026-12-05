import 'server-only';
import { askJson, hasAi, MODELS } from './ai';
import { normalize } from './answers';
import type { Question } from './data';
import { FLAG_LABELS, type FlagReason } from './flags';
import { rateQuestions } from './quality';
import { fullRecipe, recordFeedback } from './learning';
import { createAdminClient } from './supabase/admin';

export type RewriteAction = 'rewrite' | 'archive' | 'keep';
type Snap = { prompt: string; answer: string; format: string };
export type RewriteResult = { action: RewriteAction; note: string; before?: Snap; after?: Snap };

type AiOut = {
  action: RewriteAction;
  note: string;
  prompt: string;
  answer: string;
  accepted: string[];
  explanation: string;
  options: string[];
  correct_option: number;
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['action', 'note', 'prompt', 'answer', 'accepted', 'explanation', 'options', 'correct_option'],
  properties: {
    action: { type: 'string', enum: ['rewrite', 'archive', 'keep'], description: 'rewrite = popravi pitanje; archive = makni iz treninga (ne da se spasiti ili je netočno bez izvora); keep = pitanje je dobro, ništa ne mijenjaj' },
    note: { type: 'string', description: 'jedna rečenica na hrvatskom: što si napravio i zašto' },
    prompt: { type: 'string', description: 'novi tekst pitanja (kod keep/archive ponovi stari)' },
    answer: { type: 'string' },
    accepted: { type: 'array', items: { type: 'string' } },
    explanation: { type: 'string' },
    options: { type: 'array', items: { type: 'string' }, description: 'samo za ABC, inače prazno' },
    correct_option: { type: 'integer', description: 'indeks od 0 za ABC, inače -1' },
  },
};

const SYSTEM = `Ti si urednik pitanja za nogometni pub kviz. Dobit ćeš jedno pitanje i povratnu informaciju (prijavu člana ekipe ili uputu admina).
Odluči:
- "rewrite": popravi pitanje prema povratnoj informaciji i receptu. Zadrži istu temu i odgovor osim ako je odgovor netočan. Ako je prelagano, pitaj manje poznatog sudionika ili makni trag koji otkriva odgovor; ako je preteško, dodaj jednu pamtljivu činjenicu; ako je nejasno, preciziraj.
- "archive": ako je pitanje netočno i ne znaš pouzdano točnu verziju, ili ga se ne isplati spašavati.
- "keep": ako je pitanje dobro, a prigovor neopravdan.
Uputa admina ima prednost: ako admin traži konkretnu promjenu, napravi je (rewrite), osim ako bi pitanje postalo netočno.
Ne izmišljaj činjenice. Piši na hrvatskom.`;

/** Ono što se pamti da se AI izmjena može vratiti. */
function snapshot(q: Question) {
  return { prompt: q.prompt, answer: q.answer, accepted: q.accepted, explanation: q.explanation, options: q.options, correct_option: q.correct_option, status: q.status, quality: q.quality ?? null };
}

/**
 * AI uređuje pitanje prema uputi (admin) ili prijavama (ekipa) i odmah primjenjuje odluku.
 * Prethodna verzija ostaje u previous_version, pa se izmjena može vratiti.
 */
export async function aiEditQuestion(questionId: number, feedback: string): Promise<RewriteResult> {
  if (!hasAi()) throw new Error('AI nije dostupan (nema API ključa).');
  const admin = createAdminClient();
  const { data: q } = await admin.from('questions').select('*').eq('id', questionId).single<Question>();
  if (!q) throw new Error('Pitanje ne postoji');

  const out = await askJson<AiOut>({
    model: MODELS.extract,
    system: `${SYSTEM}\n\n${await fullRecipe()}`,
    schema: SCHEMA,
    thinking: 'on',
    maxTokens: 16000,
    content: `Pitanje [${q.format}]:
${q.prompt}
${q.options?.length ? `Opcije: ${q.options.join(' | ')} (točna: ${q.correct_option})\n` : ''}Odgovor: ${q.answer}
Varijante: ${q.accepted.join(', ') || '–'}
Objašnjenje: ${q.explanation ?? '–'}
Izvor: ${q.source_url ?? '–'}

Povratna informacija:
${feedback}`,
  });

  const before = { prompt: q.prompt, answer: q.answer, format: q.format };
  if (out.action === 'keep') {
    if (q.status === 'flagged') await admin.from('questions').update({ status: 'active' }).eq('id', q.id);
    return { action: 'keep', note: out.note, before, after: before };
  }
  if (out.action === 'archive') {
    await admin.from('questions').update({ status: 'archived', previous_version: snapshot(q) }).eq('id', q.id);
    return { action: 'archive', note: out.note, before };
  }

  const isAbc = q.format === 'ABC' && out.options.length >= 2;
  const next = {
    prompt: out.prompt.trim() || q.prompt,
    answer: out.answer.trim() || q.answer,
    accepted: out.accepted.filter((a) => a.trim() && normalize(a) !== normalize(out.answer)),
    explanation: out.explanation.trim() || null,
    options: isAbc ? out.options : q.options,
    correct_option: isAbc && out.correct_option >= 0 ? out.correct_option : q.correct_option,
  };
  const [quality] = await rateQuestions([{ ...next, format: q.format }]);
  await admin
    .from('questions')
    .update({
      ...next,
      quality: quality ?? q.quality ?? null,
      previous_version: snapshot(q),
      // prijavljeno pitanje se nakon popravka vraća u trening; nacrt ostaje nacrt
      status: q.status === 'flagged' ? 'active' : q.status,
    })
    .eq('id', q.id);
  return { action: 'rewrite', note: out.note, before, after: { prompt: next.prompt, answer: next.answer, format: q.format } };
}

/** Vrati pitanje na verziju prije zadnje AI izmjene. */
export async function restorePrevious(questionId: number) {
  const admin = createAdminClient();
  const { data: q } = await admin.from('questions').select('previous_version').eq('id', questionId).single();
  const prev = q?.previous_version as Record<string, unknown> | null;
  if (!prev) return false;
  await admin.from('questions').update({ ...prev, previous_version: null }).eq('id', questionId);
  return true;
}

/** Prijave (razlozi + prijedlozi) pretvorene u povratnu informaciju za AI. */
export function flagsToFeedback(flags: { reason: FlagReason; note: string | null; isAdmin?: boolean }[]) {
  return flags
    .map((f) => `- ${f.isAdmin ? 'Admin' : 'Član ekipe'}: ${FLAG_LABELS[f.reason]}${f.note ? ` – "${f.note}"` : ''}`)
    .join('\n');
}

/** AI obrađuje sve otvorene prijave jednog pitanja i zapisuje što je napravio. Ako AI ne uspije, prijave ostaju otvorene za admina. */
export async function processOpenFlags(questionId: number): Promise<RewriteResult | null> {
  const admin = createAdminClient();
  const { data: flags } = await admin
    .from('question_flags')
    .select('id,user_id,reason,note,profiles(role)')
    .eq('question_id', questionId)
    .is('resolved_at', null);
  if (!flags?.length) return null;
  const feedback = flagsToFeedback(
    flags.map((f) => ({ reason: f.reason as FlagReason, note: f.note, isAdmin: (f.profiles as unknown as { role: string } | null)?.role === 'admin' })),
  );
  try {
    const r = await aiEditQuestion(questionId, feedback);
    await admin
      .from('question_flags')
      .update({ resolved_at: new Date().toISOString(), ai_action: { action: r.action, note: r.note, at: new Date().toISOString() } })
      .in('id', flags.map((f) => f.id));
    // svaka prijava je i pouka za ubuduće
    for (const f of flags) {
      await recordFeedback({ source: 'flag', questionId, userId: f.user_id, reason: f.reason, note: f.note, before: r.before, after: r.after, aiAction: `${r.action}: ${r.note}` });
    }
    return r;
  } catch (e) {
    console.error('AI obrada prijave nije uspjela', e);
    return null;
  }
}
