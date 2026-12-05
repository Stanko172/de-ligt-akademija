import 'server-only';
import type { Question } from './data';
import { askJson, MODELS } from './ai';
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

/** Pitanja u starim formatima: Transfer put (prelazi u Karijeru) i Postava bez brojeva dresova. */
export async function pendingUpgrades(skip: number[], limit: number) {
  const { data } = await createAdminClient().from('questions').select(COLS).in('status', ['active', 'draft']).in('format', ['Transfer put', 'Postava']).limit(200);
  return ((data ?? []) as unknown as Row[])
    .filter((q) => !skip.includes(q.id))
    .filter((q) => q.format === 'Transfer put' || (q.format === 'Postava' && (q.lineup?.players ?? []).some((p) => !Number.isInteger(p.number))))
    .slice(0, limit);
}

const UPGRADE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['sure', 'prompt', 'numbers', 'note'],
  properties: {
    sure: { type: 'boolean', description: 'true samo ako pouzdano znaš sve podatke' },
    prompt: { type: 'string', description: 'Karijera: novi prompt; Postava: prazno' },
    numbers: { type: 'array', items: { type: 'integer' }, description: 'Postava: brojevi dresova za 11 igrača istim redom; inače []' },
    note: { type: 'string' },
  },
};

/** Prevedi staro pitanje u novi format (uz provjeru činjenica). Ako AI nije siguran, pitanje se makne (stara verzija ostaje). */
export async function upgradeOne(q: Row): Promise<string> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const archive = async (note: string) => {
    await admin.from('questions').update({ status: 'archived', previous_version: snap(q), quality: { verdict: 'sumnjivo', note, checked_at: now } }).eq('id', q.id);
    return `✕ #${q.id} ${q.answer}: ${note}`;
  };
  if (q.format === 'Postava') {
    const players = q.lineup?.players ?? [];
    const out = await askJson<{ sure: boolean; numbers: number[]; note: string }>({
      model: MODELS.extract,
      thinking: 'on',
      maxTokens: 16000,
      system: 'Ti si nogometni statističar. Za zadanu utakmicu napiši brojeve dresova koje su igrači nosili u toj utakmici. Ako ijedan broj ne znaš pouzdano, "sure": false.',
      schema: UPGRADE_SCHEMA,
      content: `Utakmica: ${q.lineup?.title ?? q.prompt}\nIgrači (redom): ${players.map((p) => p.name).join(', ')}`,
    });
    if (!out.sure || out.numbers.length !== players.length || out.numbers.some((n) => !Number.isInteger(n) || n < 1 || n > 99)) return archive('Brojevi dresova nisu pouzdani.');
    const lineup = { ...q.lineup!, players: players.map((p, i) => ({ ...p, number: out.numbers[i] })) };
    const [f] = await factCheck([{ ...(q as unknown as FactInput), lineup }]);
    if (!f || f.verdict === 'netocno') return archive(`Postava nije prošla provjeru: ${f?.problem ?? 'provjera nije uspjela'}`);
    await admin.from('questions').update({ lineup, previous_version: snap(q) }).eq('id', q.id);
    return `✎ #${q.id} ${q.lineup?.title ?? q.answer}: dodani brojevi dresova`;
  }
  // Transfer put → Karijera s nastupima i golovima
  const out = await askJson<{ sure: boolean; prompt: string; note: string }>({
    model: MODELS.extract,
    thinking: 'on',
    maxTokens: 16000,
    system: `Ti si nogometni statističar. Za zadanog igrača napiši karijeru kao infobox na Wikipediji, TOČNO u ovom obliku:
Karijera:
2003–2004 Brotnjo 14 (2)
2004 → Željezničar (pos.) 14 (3)
Reprezentacija:
2004–2006 Hrvatska U-21 12 (3)
2006–2014 Hrvatska 40 (3)
Samo seniorski klubovi, nastupi i golovi u prvenstvu kao na Wikipediji. Dio "Reprezentacija:" samo ako je igrao za reprezentaciju (uključujući mlade selekcije). Bez imena igrača i bez pitanja na kraju. Ako brojke ne znaš pouzdano, "sure": false.`,
    schema: UPGRADE_SCHEMA,
    content: `Igrač: ${q.answer}\nPoznati put klubova: ${q.prompt}`,
  });
  if (!out.sure || !out.prompt.trim()) return archive('Karijeru s brojkama nije moguće pouzdano složiti.');
  const next = { ...(q as unknown as FactInput), format: 'Karijera', prompt: out.prompt.trim() };
  const [f] = await factCheck([next]);
  if (!f || f.verdict === 'netocno') return archive(`Karijera nije prošla provjeru: ${f?.problem ?? 'provjera nije uspjela'}`);
  const prompt = f.verdict === 'ispravljeno' && f.prompt ? f.prompt : next.prompt;
  await admin.from('questions').update({ format: 'Karijera', prompt, previous_version: snap(q) }).eq('id', q.id);
  return `✎ #${q.id} ${q.answer}: transfer-put pretvoren u karijeru`;
}
