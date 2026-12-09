import 'server-only';
import type { Question } from './data';
import { askJson, MODELS } from './ai';
import { factCheck, type FactInput } from './factcheck';
import { careerPrompt, wikiCareer } from './wiki';
import { aiEditQuestion } from './rewrite';
import { recordFeedback } from './learning';
import { createAdminClient } from './supabase/admin';
import { aiChange, isLive } from './proposals';

const BAD = ['prelagano', 'pretesko', 'suho', 'sumnjivo'];
const COLS = 'id,prompt,answer,accepted,explanation,format,options,correct_option,list_items,lineup,status,quality,previous_version,source_label';
type Row = Pick<Question, 'source_label' | 'id' | 'prompt' | 'answer' | 'accepted' | 'explanation' | 'format' | 'options' | 'correct_option' | 'list_items' | 'lineup' | 'status' | 'quality'> & { previous_version: unknown };

/** Pitanja koja još čekaju urednika (bilo koja AI oznaka osim "ok"), bez onih već obrađenih u ovom krugu. */
export async function pendingForEditor(skip: number[], limit: number) {
  let q = createAdminClient().from('questions').select(COLS).in('status', ['active', 'draft']).in('quality->>verdict', BAD).is('pending_edit', null).order('status').limit(limit);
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
async function editOneInner(q: Row): Promise<string> {
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const verdict = q.quality?.verdict ?? '';
  // nacrt: izmjena odmah, ali NE ide u trening (to radi admin); aktivno pitanje: izmjena/micanje je prijedlog za admina
  const ok = async (patch: Record<string, unknown>, note: string) => {
    const quality = { verdict: 'ok', note, checked_at: now };
    if (Object.keys(patch).length && isLive(q.status)) {
      await aiChange(q, { kind: 'edit', patch: { ...patch, quality }, note, source: 'editor' });
      return;
    }
    await admin.from('questions').update({ ...patch, quality }).eq('id', q.id);
  };
  const remove = async (note: string, keepPrev = false) => {
    const quality = { verdict: q.quality?.verdict ?? 'sumnjivo', note, checked_at: now };
    await aiChange(q, { kind: 'archive', patch: { quality }, note, source: 'editor', ...(keepPrev ? {} : { previous: snap(q) }) });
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
      return `${isLive(q.status) ? '→ prijedlog' : '✎'} #${q.id} ${q.answer}: ${f.problem}`;
    }
    await remove(`Netočno: ${f.problem}`);
    return `${isLive(q.status) ? '→ prijedlog: makni' : '✕'} #${q.id} ${q.answer}: ${f.problem}`;
  }

  // karijera i postava su tablica/igralište s točnim podacima – ne prerađuju se tekstom; ako nisu taman, maknu se
  if (q.format === 'Karijera' || q.format === 'Postava' || q.format === 'Slika') {
    await remove(`${verdict}: ${q.quality?.note ?? ''}`);
    return `✕ #${q.id} ${q.answer}: ${verdict} (${q.format.toLowerCase()} se ne prerađuje)`;
  }

  // prelagano / preteško / suho: AI urednik preradi prema napomeni
  const r = await aiEditQuestion(q.id, `Automatska ocjena: ${verdict}. ${q.quality?.note ?? ''}\nPreradi pitanje da bude taman za ekipu (prema receptu). Ako se ne da spasiti, arhiviraj.`, 'editor');
  if (r.action === 'archive') return `${r.proposed ? '→ prijedlog: makni' : '✕'} #${q.id} ${q.answer}: ${r.note}`;
  if (r.rejected) {
    await remove(`${verdict}: ${r.note}`);
    return `✕ #${q.id} ${q.answer}: ${r.note}`;
  }
  if (r.action === 'keep') {
    await ok({}, `AI urednik: ${r.note}`);
    return `✓ #${q.id} ${q.answer}: zadržano – ${r.note}`;
  }
  // prerada je već prošla provjeru činjenica (u aiEditQuestion); ovdje samo nova ocjena stila
  const v2 = r.quality?.verdict;
  if (v2 === 'ok' || v2 === 'sumnjivo') {
    if (r.proposed) return `→ prijedlog #${q.id} ${r.after?.answer ?? q.answer}: ${r.note}`;
    await ok({}, `Preradio AI urednik: ${r.note}`);
    return `✎ #${q.id} ${r.after?.answer ?? q.answer}: ${r.note}`;
  }
  await remove(`Ni nakon prerade nije taman (${v2 ?? 'neocijenjeno'}).`, true);
  return `✕ #${q.id} ${q.answer}: ni nakon prerade nije taman`;
}

/** Pitanja u starim formatima: Transfer put (prelazi u Karijeru) i Postava bez brojeva dresova. */
export async function pendingUpgrades(skip: number[], limit: number) {
  const { data } = await createAdminClient().from('questions').select(COLS).eq('status', 'draft').in('format', ['Transfer put', 'Postava', 'Karijera', 'Asocijacija']).limit(200);
  return ((data ?? []) as unknown as Row[])
    .filter((q) => !skip.includes(q.id))
    .filter(
      (q) =>
        q.format === 'Transfer put' ||
        // karijera s Wikipedije bez reprezentacije (prva verzija je nije čitala) – osvježi, ne troši AI tokene
        (q.format === 'Karijera' && q.source_label === 'Wikipedia' && !/Reprezentacij/i.test(q.prompt)) ||
        (q.format === 'Postava' && (q.lineup?.players ?? []).some((p) => !Number.isInteger(p.number))) ||
        // asocijacija bez rješenja stupaca (stari zapis) – AI složi 4 stupca s rješenjima
        (q.format === 'Asocijacija' && (q.list_items?.length ?? 0) !== 4),
    )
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
  if (q.format === 'Asocijacija') {
    const out = await askJson<{ sure: boolean; columns: { terms: string[]; solution: string }[]; note: string }>({
      model: MODELS.extract,
      thinking: 'on',
      maxTokens: 16000,
      system: `Ti slažeš asocijacije za nogometni pub kviz: 4 stupca (A–D), svaki 4 pojma (najteži prvi) i rješenje stupca; 4 rješenja zajedno vode do konačnog rješenja.
Rješenje stupca nikad nije napisano među njegovim pojmovima. Ako stupci već postoje, zadrži njihove pojmove i samo napiši točna rješenja; ako ne postoje (ili ih je manje od 4), složi ih od poznatih činjenica o konačnom rješenju.
Samo činjenice u koje si siguran; ako nisi, "sure": false.`,
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['sure', 'columns', 'note'],
        properties: {
          sure: { type: 'boolean' },
          note: { type: 'string' },
          columns: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['terms', 'solution'], properties: { terms: { type: 'array', items: { type: 'string' } }, solution: { type: 'string' } } },
          },
        },
      },
      content: `Konačno rješenje: ${q.answer}\nSadašnje pitanje:\n${q.prompt}${q.explanation ? `\nObjašnjenje: ${q.explanation}` : ''}`,
    });
    const cols = out.columns.filter((c) => c.solution && c.terms.length === 4);
    if (!out.sure || cols.length !== 4) return archive('Asocijaciju nije moguće pouzdano složiti u 4 stupca.');
    const prompt = cols.map((c, k) => `${'ABCD'[k]}: ${c.terms.join(' · ')}`).join('\n');
    const list_items = cols.map((c) => ({ answer: c.solution, accepted: [] as string[] }));
    const [f] = await factCheck([{ ...(q as unknown as FactInput), prompt, list_items }]);
    if (!f || f.verdict === 'netocno') return archive(`Asocijacija nije prošla provjeru: ${f?.problem ?? 'provjera nije uspjela'}`);
    await admin.from('questions').update({ prompt, list_items, previous_version: snap(q) }).eq('id', q.id);
    return `✎ #${q.id} ${q.answer}: asocijacija složena u 4 stupca s rješenjima`;
  }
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
  // Transfer put → Karijera: tablica s Wikipedije (klubovi, nastupi, golovi, reprezentacija)
  let c: Awaited<ReturnType<typeof wikiCareer>> = null;
  try {
    c = await wikiCareer(q.answer);
  } catch {}
  if (!c) return archive('Na Wikipediji nema karijere za ovog igrača.');
  await admin
    .from('questions')
    .update({ format: 'Karijera', prompt: careerPrompt(c), source_url: `https://en.wikipedia.org/wiki/${encodeURIComponent(c.title.replace(/ /g, '_'))}`, source_label: 'Wikipedia', previous_version: snap(q) })
    .eq('id', q.id);
  return `✎ #${q.id} ${q.answer}: karijera s Wikipedije${c.national.length ? ' (s reprezentacijom)' : ''}`;
}

/** AI urednik za jedno pitanje + bilješka za učenje (što je bilo krivo i što je napravljeno), da sljedeći krugovi ne ponavljaju iste greške. */
export async function editOne(q: Row): Promise<string> {
  const result = await editOneInner(q);
  if (!result.startsWith('✓') || result.includes('zadržano')) {
    const { data: after } = await createAdminClient().from('questions').select('prompt,answer,format,status').eq('id', q.id).single();
    const verdict = q.quality?.verdict ?? '';
    await recordFeedback({
      source: verdict === 'sumnjivo' ? 'ai_factcheck' : 'ai_editor',
      questionId: q.id,
      reason: verdict,
      note: q.quality?.note ?? null,
      before: { prompt: q.prompt, answer: q.answer, format: q.format },
      after: after && after.prompt !== q.prompt ? { prompt: after.prompt, answer: after.answer, format: after.format } : null,
      aiAction: result.replace(/^\S+\s+#\d+\s+/, '').slice(0, 300),
    });
  }
  return result;
}
