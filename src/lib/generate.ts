import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { ai, askJson, MODELS } from './ai';
import { normalize } from './answers';
import { rateQuestions } from './quality';
import { RECIPE } from './recipe';
import { createAdminClient } from './supabase/admin';
import { FORMATS, TOPICS } from './topics';

/** Koliko pitanja generator dodaje po pokretanju (može se mijenjati u Vercelu). */
const PER_RUN = Math.min(20, Math.max(1, Number(process.env.GENERATOR_PER_RUN ?? 8)));

const SOURCES = `Domaći portali: index.hr/sport, sportske.jutarnji.hr, sportnet.hr, 24sata.hr/sport, gol.dnevnik.hr, slobodnadalmacija.hr/sport, klix.ba/sport, sport.ba, sportsport.ba, hns.family, nfsbih.ba.
Strani: bbc.com/sport, theguardian.com/football, uefa.com, fifa.com, marca.com, kicker.de, gazzetta.it, lequipe.fr, transfermarkt, en.wikipedia.org (i hr.wikipedia.org).`;

type Candidate = { story: string; facts: string; source_url: string };

type Generated = {
  prompt: string;
  answer: string;
  accepted: string[];
  explanation: string;
  format: string;
  options: string[];
  correct_option: number;
  list_items: { answer: string; accepted: string[] }[];
  revealed_item: string;
  topics: string[];
  trick: string;
  difficulty: number;
  source_url: string;
};

const GEN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['prompt', 'answer', 'accepted', 'explanation', 'format', 'options', 'correct_option', 'list_items', 'revealed_item', 'topics', 'trick', 'difficulty', 'source_url'],
        properties: {
          prompt: { type: 'string' },
          answer: { type: 'string' },
          accepted: { type: 'array', items: { type: 'string' }, description: 'varijante: prezime, bez kvačica, nadimak' },
          explanation: { type: 'string', description: 'kratki kontekst nakon odgovora' },
          format: { type: 'string', enum: [...FORMATS.filter((f) => f !== 'Slika' && f !== 'Postava')] },
          options: { type: 'array', items: { type: 'string' }, description: 'ABC: ["A) …","B) …","C) …","D) …"], inače prazno' },
          correct_option: { type: 'integer', description: 'indeks od 0; -1 ako nije ABC' },
          list_items: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['answer', 'accepted'], properties: { answer: { type: 'string' }, accepted: { type: 'array', items: { type: 'string' } } } },
            description: 'Damoklov mač / Nabrajanje: sve stavke, inače prazno',
          },
          revealed_item: { type: 'string', description: 'Damoklov mač: otkrivene stavke odvojene zarezom, inače prazno' },
          topics: { type: 'array', items: { type: 'string', enum: [...TOPICS] } },
          trick: { type: 'string', description: 'kratko: koji je kut/trik' },
          difficulty: { type: 'integer' },
          source_url: { type: 'string', description: 'URL izvora iz istraživanja koji potvrđuje činjenice' },
        },
      },
    },
  },
};

/** Korak 1: Claude pretražuje web (portali, Wikipedia) i vraća kandidate za pitanja s izvorima. */
async function research(avoid: string[], log: string[]): Promise<Candidate[]> {
  const today = new Date().toISOString().slice(0, 10);
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `Danas je ${today}. Pronađi materijal za ${PER_RUN * 2} pitanja za nogometni kviz prema receptu ispod.
Pola neka krene od svježih vijesti iz zadnjih dana (domaće i strane) kao POVODA, pa ide sloj dublje (povijest, manje poznat sudionik, balkanska veza). Pola neka bude iz razdoblja 1994.–2015. (velike utakmice, finala, SP/EP, kultni igrači), provjereno na Wikipediji ili službenim stranicama.
Za svaku priču nađi i JEDNU pamtljivu činjenicu o sudioniku koji bi bio odgovor. Provjeri činjenice u izvoru.

Gdje tražiti:
${SOURCES}

Izbjegavaj ove odgovore (već su u bazi): ${avoid.join(', ')}.

${RECIPE}

Na kraju odgovori SAMO JSON nizom između <kandidati> i </kandidati>, ovako:
<kandidati>[{"story": "kratko o priči", "facts": "provjerene činjenice, uključujući odgovor i pamtljivu činjenicu", "source_url": "https://..."}]</kandidati>`,
    },
  ];

  let text = '';
  let stop = '';
  for (let turn = 0; turn < 5; turn++) {
    const res = await ai()
      .messages.stream({
        model: MODELS.extract,
        max_tokens: 32000,
        messages,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 10 }],
      })
      .finalMessage();
    text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    stop = res.stop_reason ?? '';
    if (res.stop_reason !== 'pause_turn') break;
    // Dugo pretraživanje: API pauzira, a mi nastavljamo isti potez
    messages.push({ role: 'assistant', content: res.content });
  }

  // Kandidati između oznaka; ako ih model zaboravi, uzmi zadnji JSON niz iz teksta
  const tagged = text.match(/<kandidati>([\s\S]*?)<\/kandidati>/)?.[1];
  const raw = tagged ?? text.match(/\[\s*\{[\s\S]*\}\s*\]/)?.[0];
  if (!raw) {
    log.push(`Istraživanje nije vratilo kandidate (stop_reason: ${stop}). Kraj odgovora: ${text.slice(-300) || '(prazno)'}`);
    return [];
  }
  try {
    const list = JSON.parse(raw) as Candidate[];
    log.push(`Istraživanje: ${list.length} kandidata.`);
    return list.filter((c) => c && c.facts);
  } catch {
    log.push('Kandidati nisu ispravan JSON.');
    return [];
  }
}

/** Korak 2: od kandidata napravi pitanja po receptu, uz primjere stila iz prezentacija i dobrih pitanja. */
async function form(candidates: Candidate[], examples: string, avoid: string[]): Promise<Generated[]> {
  const res = await askJson<{ questions: Generated[] }>({
    model: MODELS.extract,
    system: `Ti pišeš pitanja za nogometni pub kviz ekipe iz Hrvatske/BiH. Strogo se drži recepta.\n\n${RECIPE}`,
    schema: GEN_SCHEMA,
    maxTokens: 32000,
    thinking: 'on',
    content: `Primjeri pitanja koja ekipi odgovaraju (stil i težina):
${examples}

Već u bazi (ne ponavljaj): ${avoid.join(', ')}

Materijal iz istraživanja:
${candidates.map((c, i) => `#${i + 1} ${c.story}\nČinjenice: ${c.facts}\nIzvor: ${c.source_url}`).join('\n\n')}

Napravi ${PER_RUN} najboljih pitanja. Koristi samo činjenice iz materijala. Raznoliki formati (većina Otvoreno, ponešto ABC/Tragovi/Karijera/Transfer put/Damoklov mač) i teme. Ako je materijal slab, radije napravi manje pitanja nego loša.`,
  });
  return res.questions;
}

async function styleExamples(): Promise<string> {
  const admin = createAdminClient();
  const [{ data: refs }, { data: good }] = await Promise.all([
    admin.from('reference_questions').select('prompt,answer').order('created_at', { ascending: false }).limit(40),
    admin.from('questions').select('prompt,answer').eq('status', 'active').in('origin', ['manual', 'generated']).eq('quality->>verdict', 'ok').order('id', { ascending: false }).limit(40),
  ]);
  const pick = <T,>(a: T[] | null, n: number) => [...(a ?? [])].sort(() => Math.random() - 0.5).slice(0, n);
  const lines = [
    ...pick(refs, 8).map((q) => `[s kviza] ${q.prompt} → ${q.answer}`),
    ...pick(good, 10).map((q) => `[ekipi taman] ${q.prompt} → ${q.answer}`),
  ];
  return lines.join('\n') || '(još nema primjera)';
}

/** Cijeli dnevni krug: istraži → formiraj → provjeri kvalitetu → ubaci. Dobra pitanja idu ravno u trening, sumnjiva u nacrte. */
export async function runGeneration(trigger: 'cron' | 'manual') {
  const admin = createAdminClient();
  const { data: run } = await admin.from('generation_runs').insert({ trigger }).select('id').single();
  const log: string[] = [];
  const finish = async (status: 'done' | 'failed', active = 0, draft = 0) => {
    if (run) await admin.from('generation_runs').update({ status, finished_at: new Date().toISOString(), added_active: active, added_draft: draft, log: log.join('\n') }).eq('id', run.id);
    return { status, active, draft, log };
  };

  try {
    const { data: existing } = await admin.from('questions').select('answer').in('status', ['active', 'draft', 'flagged']);
    const answers = (existing ?? []).map((q) => q.answer as string);
    const avoid = answers.filter((a) => a.length < 40).slice(-300);

    const candidates = await research(avoid, log);
    if (!candidates.length) return finish('failed');

    const generated = await form(candidates, await styleExamples(), avoid);
    const seen = new Set(answers.map(normalize));
    const fresh = generated.filter((q) => {
      const n = normalize(q.answer);
      if (!n || seen.has(n)) return false;
      seen.add(n);
      return true;
    });
    log.push(`Formirano: ${generated.length}, novih (bez duplikata): ${fresh.length}.`);
    if (!fresh.length) return finish('done');

    const ratings = await rateQuestions(fresh);
    const now = new Date().toISOString();
    const rows = fresh.map((q, i) => {
      const ok = ratings[i]?.verdict === 'ok';
      let host = 'Izvor';
      try {
        host = new URL(q.source_url).hostname.replace(/^www\./, '');
      } catch {}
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
        needs_full_name: false,
        topics: q.topics.length ? q.topics : ['Povijest'],
        trick: q.trick || null,
        difficulty: Math.min(5, Math.max(1, q.difficulty || 3)),
        source_url: q.source_url || null,
        source_label: host.includes('wikipedia') ? 'Wikipedia' : host,
        verified: false,
        status: ok ? 'active' : 'draft',
        published_at: ok ? now : null,
        origin: 'generated',
        quality: ratings[i],
      };
    });
    const { error } = await admin.from('questions').insert(rows);
    if (error) {
      log.push(`Greška pri spremanju: ${error.message}`);
      return finish('failed');
    }
    const active = rows.filter((r) => r.status === 'active').length;
    log.push(`Ubačeno: ${active} u trening, ${rows.length - active} u nacrte (AI je vidio problem).`);
    return finish('done', active, rows.length - active);
  } catch (e) {
    log.push(`Greška: ${e instanceof Error ? e.message : String(e)}`);
    console.error('Generator nije uspio', e);
    return finish('failed');
  }
}
