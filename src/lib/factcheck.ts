import 'server-only';
import { askJson, hasAi, MODELS } from './ai';
import { createAdminClient } from './supabase/admin';

export type FactInput = {
  prompt: string;
  answer: string;
  explanation?: string | null;
  format: string;
  options?: string[] | null;
  correct_option?: number | null;
  list_items?: { answer: string }[] | null;
  lineup?: { title?: string; formation: string; players: { name: string; hidden?: boolean }[] } | null;
  kind?: string;
};

export type FactResult = {
  verdict: 'tocno' | 'ispravljeno' | 'netocno';
  problem: string;
  prompt: string;
  answer: string;
  explanation: string;
};

const SYSTEM = `Ti si strogi provjeravatelj činjenica za nogometni pub kviz. Svako pitanje mora biti 100 % točno – ekipa uči iz njih.
Za svako pitanje provjeri SVAKU tvrdnju: klubove i redoslijed klubova, godine, rezultate, strijelce, brojke, rekorde (je li rekord još uvijek rekord?), nadimke, tko je bio trener, je li odgovor jedini točan.
Razmisli polako o svakoj činjenici iz svog znanja.

Odluke:
- "tocno": sve tvrdnje su točne (ili se odnose na vijesti iz zadnjih tjedana koje ne možeš znati – njih prihvati, provjeri samo povijesne činjenice).
- "ispravljeno": jedna ili više sitnih grešaka koje sigurno znaš popraviti (kriva godina, rezultat, nedostaje klub u nizu, zastarjeli rekord). Vrati ispravljen prompt/answer/explanation, isti stil i format. Kod ABC, nabrajanja i postave smiješ ispravljati samo prompt i explanation; ako je greška u opcijama, popisu ili postavi – "netocno".
- "netocno": odgovor je kriv, glavna tvrdnja je kriva, pitanje ima više točnih odgovora, ili ne znaš pouzdano točnu verziju.
Ako nisi siguran je li nešto točno, a radi se o ključnoj činjenici, radije "netocno" nego pustiti grešku.
"problem": jedna kratka rečenica na hrvatskom: što je bilo krivo (prazno ako je točno).
Kod "tocno" i "netocno" prompt/answer/explanation ponovi nepromijenjene.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['results'],
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'verdict', 'problem', 'prompt', 'answer', 'explanation'],
        properties: {
          index: { type: 'integer' },
          verdict: { type: 'string', enum: ['tocno', 'ispravljeno', 'netocno'] },
          problem: { type: 'string' },
          prompt: { type: 'string' },
          answer: { type: 'string' },
          explanation: { type: 'string' },
        },
      },
    },
  },
};

function describe(q: FactInput, i: number) {
  const parts = [`#${i} [${q.format}]${q.kind === 'vijest' ? ' (povod je svježa vijest)' : ''}`, `Pitanje: ${q.prompt}`, `Odgovor: ${q.answer}`];
  if (q.options?.length) parts.push(`Opcije: ${q.options.join(' | ')} (točna: ${q.correct_option ?? '?'})`);
  if (q.list_items?.length) parts.push(`Sve stavke: ${q.list_items.map((x) => x.answer).join(', ')}`);
  if (q.lineup) parts.push(`Postava ${q.lineup.title ?? ''} (${q.lineup.formation}): ${q.lineup.players.map((p) => p.name).join(', ')}`);
  if (q.explanation) parts.push(`Objašnjenje: ${q.explanation}`);
  return parts.join('\n');
}

/** Stroga provjera činjenica (jači model uz razmišljanje), po 10 pitanja u pozivu, pozivi paralelno. null = nije provjereno. */
export async function factCheck(qs: FactInput[], signal?: AbortSignal): Promise<(FactResult | null)[]> {
  if (!qs.length || !hasAi()) return qs.map(() => null);
  const out: (FactResult | null)[] = qs.map(() => null);
  const chunks: number[][] = [];
  for (let k = 0; k < qs.length; k += 10) chunks.push(qs.slice(k, k + 10).map((_, j) => k + j));
  await Promise.all(
    chunks.map(async (idx) => {
      try {
        const res = await askJson<{ results: (FactResult & { index: number })[] }>({
          model: MODELS.extract,
          system: SYSTEM,
          schema: SCHEMA,
          thinking: 'on',
          maxTokens: 32000,
          signal,
          content: `Provjeri činjenice:\n\n${idx.map((i, j) => describe(qs[i], j)).join('\n\n')}`,
        });
        for (const r of res.results) if (idx[r.index] !== undefined) out[idx[r.index]] = r;
      } catch (e) {
        console.error('Provjera činjenica nije uspjela', e);
      }
    }),
  );
  return out;
}

/** Provjeri činjenice svih pitanja jednog pokretanja i odmah primijeni: ispravi ili makni iz treninga (stara verzija ostaje za "Vrati"). */
export async function factCheckRun(runId: number) {
  const admin = createAdminClient();
  const { data } = await admin
    .from('questions')
    .select('id,prompt,answer,accepted,explanation,format,options,correct_option,list_items,lineup,status,quality')
    .eq('generation_run_id', runId)
    .in('status', ['active', 'draft']);
  const rows = data ?? [];
  const results = await factCheck(rows as FactInput[]);
  let fixed = 0;
  let removed = 0;
  const notes: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const q = rows[i];
    const r = results[i];
    if (!r || r.verdict === 'tocno') continue;
    const previous_version = { prompt: q.prompt, answer: q.answer, accepted: q.accepted, explanation: q.explanation, options: q.options, correct_option: q.correct_option, status: q.status, quality: q.quality };
    const quality = { ...(q.quality ?? {}), note: `Provjera činjenica: ${r.problem}`, checked_at: new Date().toISOString() };
    if (r.verdict === 'netocno') {
      await admin.from('questions').update({ status: 'archived', previous_version, quality }).eq('id', q.id);
      removed++;
      notes.push(`✕ #${q.id} ${q.answer}: ${r.problem}`);
    } else {
      await admin.from('questions').update({ prompt: r.prompt, answer: r.answer || q.answer, explanation: r.explanation || q.explanation, previous_version, quality }).eq('id', q.id);
      fixed++;
      notes.push(`✎ #${q.id} ${q.answer}: ${r.problem}`);
    }
  }
  return { checked: results.filter(Boolean).length, total: rows.length, fixed, removed, notes };
}
