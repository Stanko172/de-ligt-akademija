import 'server-only';
import type { Question } from './data';
import { factCheck, type FactInput } from './factcheck';
import { aiEditQuestion } from './rewrite';
import { createAdminClient } from './supabase/admin';

const BAD = ['prelagano', 'pretesko', 'suho', 'sumnjivo'];
const COLS = 'id,prompt,answer,accepted,explanation,format,options,correct_option,list_items,lineup,status,quality,previous_version';
type Row = Pick<Question, 'id' | 'prompt' | 'answer' | 'accepted' | 'explanation' | 'format' | 'options' | 'correct_option' | 'list_items' | 'lineup' | 'status' | 'quality'> & { previous_version: unknown };

/** Pitanja koja još čekaju urednika (bilo koja AI oznaka osim "ok"), bez onih već obrađenih u ovom krugu. */
export async function pendingForEditor(skip: number[], limit: number) {
  let q = createAdminClient().from('questions').select(COLS).in('status', ['active', 'draft']).in('quality->>verdict', BAD).order('status').limit(limit);
  if (skip.length) q = q.not('id', 'in', `(${skip.join(',')})`);
  const { data } = await q;
  return (data ?? []) as unknown as Row[];
}

function snap(q: Row) {
  return { prompt: q.prompt, answer: q.answer, accepted: q.accepted, explanation: q.explanation, options: q.options, correct_option: q.correct_option, status: q.status, quality: q.quality };
}

/**
 * AI urednik za jedno pitanje s oznakom: sumnjivo → stroga provjera činjenica; prelagano/preteško/suho → AI ga preradi
 * pa preradu opet provjeri. Na kraju je pitanje ili "ok" (i u treningu) ili maknuto – bez oznaka koje netko mora ručno rješavati.
 */
export async function editOne(q: Row): Promise<string> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const verdict = q.quality?.verdict ?? '';
  const ok = async (patch: Record<string, unknown>, note: string) => {
    await admin
      .from('questions')
      .update({ ...patch, quality: { verdict: 'ok', note, checked_at: now }, ...(q.status === 'draft' ? { status: 'active', published_at: now } : {}) })
      .eq('id', q.id);
  };
  const remove = async (note: string, keepPrev = false) => {
    await admin
      .from('questions')
      .update({ status: 'archived', quality: { verdict: q.quality?.verdict ?? 'sumnjivo', note, checked_at: now }, ...(keepPrev ? {} : { previous_version: snap(q) }) })
      .eq('id', q.id);
  };

  if (verdict === 'sumnjivo') {
    const [f] = await factCheck([q as unknown as FactInput]);
    if (!f) return `? #${q.id} ${q.answer}: provjera nije uspjela`;
    if (f.verdict === 'tocno') {
      await ok({}, 'Činjenice potvrdila jača provjera.');
      return `✓ #${q.id} ${q.answer}: točno`;
    }
    if (f.verdict === 'ispravljeno') {
      await ok({ prompt: f.prompt || q.prompt, answer: f.answer || q.answer, explanation: f.explanation || q.explanation, previous_version: snap(q) }, `Ispravljeno: ${f.problem}`);
      return `✎ #${q.id} ${q.answer}: ${f.problem}`;
    }
    await remove(`Netočno: ${f.problem}`);
    return `✕ #${q.id} ${q.answer}: ${f.problem}`;
  }

  // prelagano / preteško / suho: AI urednik preradi prema napomeni
  const r = await aiEditQuestion(q.id, `Automatska ocjena: ${verdict}. ${q.quality?.note ?? ''}\nPreradi pitanje da bude taman za ekipu (prema receptu). Ako se ne da spasiti, arhiviraj.`);
  if (r.action === 'archive') return `✕ #${q.id} ${q.answer}: ${r.note}`;
  if (r.action === 'keep') {
    await ok({}, `AI urednik: ${r.note}`);
    return `✓ #${q.id} ${q.answer}: zadržano – ${r.note}`;
  }
  // prerada: provjeri činjenice nove verzije i novu ocjenu
  const { data } = await admin.from('questions').select(COLS).eq('id', q.id).single();
  const nq = data as unknown as Row;
  const [f] = await factCheck([nq as unknown as FactInput]);
  if (f?.verdict === 'netocno') {
    await remove(`Prerada netočna: ${f.problem}`, true);
    return `✕ #${q.id} ${q.answer}: prerada netočna – ${f.problem}`;
  }
  const fix = f?.verdict === 'ispravljeno' ? { prompt: f.prompt || nq.prompt, answer: f.answer || nq.answer, explanation: f.explanation || nq.explanation } : {};
  const v2 = nq.quality?.verdict;
  if (f && (v2 === 'ok' || v2 === 'sumnjivo')) {
    await ok(fix, `Preradio AI urednik: ${r.note}`);
    return `✎ #${q.id} ${r.after?.answer ?? q.answer}: ${r.note}`;
  }
  await remove(`Ni nakon prerade nije taman (${v2 ?? 'neocijenjeno'}).`, true);
  return `✕ #${q.id} ${q.answer}: ni nakon prerade nije taman`;
}
