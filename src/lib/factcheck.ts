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
Postupak za svako pitanje:
1. U "claims" izdvoji svaku provjerljivu tvrdnju (i samu tvrdnju da je odgovor točan) i za svaku napiši je li točna ("correct") i, ako nije, kako glasi točno ("correction").
   Tvrdnje o vijestima iz zadnjih tjedana koje ne možeš znati označi kao točne ("correct": true, "correction": "svježa vijest – ne provjeravam").
   "correct": false stavi SAMO kad znaš da je tvrdnja kriva i znaš točnu verziju – ne zato što nisi siguran.
2. Tek onda odluči. Ako su sve tvrdnje točne, odluka MORA biti "tocno".

Odluke:
- "tocno": sve tvrdnje su točne (ili se odnose na vijesti iz zadnjih tjedana koje ne možeš znati – njih prihvati, provjeri samo povijesne činjenice).
- "ispravljeno": jedna ili više sitnih grešaka koje sigurno znaš popraviti (kriva godina, rezultat, nedostaje klub u nizu, zastarjeli rekord). Vrati ispravljen prompt/answer/explanation, isti stil i format. Kod ABC, nabrajanja i postave smiješ ispravljati samo prompt i explanation; ako je greška u opcijama, popisu ili postavi – "netocno".
- "netocno": odgovor je kriv, glavna tvrdnja na kojoj pitanje stoji je kriva, ili pitanje ima više točnih odgovora.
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
        required: ['index', 'claims', 'verdict', 'problem', 'prompt', 'answer', 'explanation'],
        properties: {
          index: { type: 'integer' },
          claims: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['claim', 'correct', 'correction'],
              properties: { claim: { type: 'string' }, correct: { type: 'boolean' }, correction: { type: 'string' } },
            },
          },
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

/** Stroga provjera činjenica (jači model uz razmišljanje), po 6 pitanja u pozivu, pozivi paralelno. null = nije provjereno. */
export async function factCheck(qs: FactInput[], signal?: AbortSignal): Promise<(FactResult | null)[]> {
  if (!qs.length || !hasAi()) return qs.map(() => null);
  const out: (FactResult | null)[] = qs.map(() => null);
  const chunks: number[][] = [];
  for (let k = 0; k < qs.length; k += 6) chunks.push(qs.slice(k, k + 6).map((_, j) => k + j));
  await Promise.all(
    chunks.map(async (idx) => {
      try {
        const res = await askJson<{ results: (FactResult & { index: number; claims: { claim: string; correct: boolean; correction: string }[] })[] }>({
          model: MODELS.extract,
          system: SYSTEM,
          schema: SCHEMA,
          thinking: 'on',
          maxTokens: 32000,
          signal,
          content: `Provjeri činjenice:\n\n${idx.map((i, j) => describe(qs[i], j)).join('\n\n')}`,
        });
        for (const r of res.results) {
          if (idx[r.index] === undefined) continue;
          const wrong = (r.claims ?? []).filter((c) => !c.correct);
          // bez ijedne krive tvrdnje nema izbacivanja ni "ispravka"
          if (!wrong.length) r.verdict = 'tocno';
          else if (!r.problem) r.problem = wrong.map((c) => `${c.claim} → ${c.correction}`).join('; ');
          const q = qs[idx[r.index]];
          if (r.verdict === 'ispravljeno' && r.prompt === q.prompt && r.answer === q.answer && r.explanation === (q.explanation ?? '')) r.verdict = wrong.length ? 'netocno' : 'tocno';
          out[idx[r.index]] = r;
        }
      } catch (e) {
        console.error('Provjera činjenica nije uspjela', e);
      }
    }),
  );
  return out;
}

/**
 * Pitanja s oznakom "AI: provjeri točnost" (stara, ili ih je brzi model označio) prolaze jaču provjeru:
 * točno → oznaka nestaje, sitna greška → ispravi, netočno → makni iz treninga (stara verzija ostaje za "Vrati").
 */
export async function verifySuspect(limit = 36, signal?: AbortSignal) {
  const admin = createAdminClient();
  const { data } = await admin
    .from('questions')
    .select('id,prompt,answer,accepted,explanation,format,options,correct_option,list_items,lineup,status,quality')
    .in('status', ['active', 'draft'])
    .eq('quality->>verdict', 'sumnjivo')
    .order('status', { ascending: true }) // active prije draft
    .limit(limit);
  const rows = data ?? [];
  const results = await factCheck(rows as FactInput[], signal);
  const now = new Date().toISOString();
  const out = { checked: 0, ok: 0, fixed: 0, removed: 0, notes: [] as string[] };
  for (let i = 0; i < rows.length; i++) {
    const q = rows[i];
    const r = results[i];
    if (!r) continue;
    out.checked++;
    const previous_version = { prompt: q.prompt, answer: q.answer, accepted: q.accepted, explanation: q.explanation, options: q.options, correct_option: q.correct_option, status: q.status, quality: q.quality };
    if (r.verdict === 'tocno') {
      await admin.from('questions').update({ quality: { verdict: 'ok', note: 'Činjenice potvrdila jača provjera.', checked_at: now } }).eq('id', q.id);
      out.ok++;
    } else if (r.verdict === 'ispravljeno') {
      await admin
        .from('questions')
        .update({ prompt: r.prompt || q.prompt, answer: r.answer || q.answer, explanation: r.explanation || q.explanation, previous_version, quality: { verdict: 'ok', note: `Ispravljeno: ${r.problem}`, checked_at: now } })
        .eq('id', q.id);
      out.fixed++;
      out.notes.push(`✎ #${q.id} ${q.answer}: ${r.problem}`);
    } else {
      await admin.from('questions').update({ status: 'archived', previous_version, quality: { verdict: 'sumnjivo', note: `Netočno: ${r.problem}`, checked_at: now } }).eq('id', q.id);
      out.removed++;
      out.notes.push(`✕ #${q.id} ${q.answer}: ${r.problem}`);
    }
  }
  return out;
}
