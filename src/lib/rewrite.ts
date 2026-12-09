import 'server-only';
import { ai, hasAi, MODELS } from './ai';
import { normalize } from './answers';
import type { Question } from './data';
import { FLAG_LABELS, type FlagReason } from './flags';
import { factCheck, type FactInput } from './factcheck';
import { rateQuestions } from './quality';
import { careerPrompt, wikiCareer } from './wiki';
import type Anthropic from '@anthropic-ai/sdk';
import { fullRecipe, recordFeedback } from './learning';
import { createAdminClient } from './supabase/admin';
import { aiChange, type ProposalSource } from './proposals';

export type RewriteAction = 'rewrite' | 'archive' | 'keep';
type Snap = { prompt: string; answer: string; format: string };
export type RewriteResult = {
  action: RewriteAction;
  note: string;
  before?: Snap;
  after?: Snap;
  /** prerada odbijena (nije prošla provjeru činjenica / nema karijere) – pitanje je ostalo staro */
  rejected?: boolean;
  /** aktivno pitanje: izmjena nije primijenjena nego čeka admina kao prijedlog */
  proposed?: boolean;
  /** AI ocjena nove verzije (kod prerade) */
  quality?: { verdict: string; note: string } | null;
};

type AiOut = {
  action: RewriteAction;
  note: string;
  prompt: string;
  answer: string;
  accepted: string[];
  explanation: string;
  options: string[];
  correct_option: number;
  /** asocijacija: rješenja stupaca A–D */
  solutions?: string[];
  /** postava: imena 2–3 igrača koje skrivamo */
  hidden?: string[];
  /** nabrajanje / Damoklov mač: cijeli novi popis stavki */
  items?: string[];
};

type Lineup = { title?: string; formation: string; players: { name: string; number?: number; hidden?: boolean }[] };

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
  return { prompt: q.prompt, answer: q.answer, accepted: q.accepted, explanation: q.explanation, options: q.options, correct_option: q.correct_option, list_items: q.list_items, lineup: (q as Question & { lineup?: unknown }).lineup ?? null, status: q.status, quality: q.quality ?? null };
}

/**
 * AI uređuje pitanje prema uputi (admin), prijavama (ekipa) ili ocjeni (urednik).
 * Nacrt se izmijeni odmah; aktivno/prijavljeno pitanje dobije prijedlog koji admin odobri ili odbije (proposals.ts).
 */
export async function aiEditQuestion(questionId: number, feedback: string, source: ProposalSource = 'admin_ai'): Promise<RewriteResult> {
  if (!hasAi()) throw new Error('AI nije dostupan (nema API ključa).');
  const admin = createAdminClient();
  const { data: q } = await admin.from('questions').select('*').eq('id', questionId).single<Question>();
  if (!q) throw new Error('Pitanje ne postoji');

  const out = await editWithWeb(q, feedback, `${SYSTEM}\n\n${await fullRecipe()}`);
  const before = { prompt: q.prompt, answer: q.answer, format: q.format };
  if (out.action === 'keep') {
    // prijavljeno (skriveno) pitanje se vraća u trening samo kad admin odobri
    const r = q.status === 'flagged' ? await aiChange(q, { kind: 'publish', note: out.note, source }) : 'ignored';
    return { action: 'keep', note: out.note, before, after: before, proposed: r === 'proposed' };
  }
  if (out.action === 'archive') {
    const r = await aiChange(q, { kind: 'archive', note: out.note, source, previous: snapshot(q) });
    return { action: 'archive', note: out.note, before, proposed: r === 'proposed' };
  }

  const isAbc = q.format === 'ABC' && out.options.length >= 2;
  const next = {
    prompt: out.prompt.trim() || q.prompt,
    answer: out.answer.trim() || q.answer,
    accepted: out.accepted.filter((a) => a.trim() && normalize(a) !== normalize(out.answer)),
    explanation: out.explanation.trim() || null,
    options: isAbc ? out.options : q.options,
    correct_option: isAbc && out.correct_option >= 0 ? out.correct_option : q.correct_option,
    // asocijacija: ako je AI promijenio stupce, mijenja i njihova rješenja
    list_items:
      q.format === 'Asocijacija' && out.solutions?.filter((x) => x.trim()).length === (q.list_items?.length || 4)
        ? out.solutions.map((a, k) => ({ answer: a.trim(), accepted: normalize(a) === normalize(q.list_items?.[k]?.answer ?? '') ? (q.list_items?.[k]?.accepted ?? []) : [] }))
        : q.list_items,
  };
  // postava: vrsta ostaje postava; AI smije samo promijeniti tekst i koje (2–3) igrače skrivamo
  let lineup = (q as Question & { lineup?: Lineup | null }).lineup ?? null;
  if (q.format === 'Postava' && lineup) {
    const names = new Map(lineup.players.map((p) => [normalize(p.name), p.name]));
    const hidden = (out.hidden ?? []).map((h) => names.get(normalize(h))).filter((x): x is string => !!x);
    if (hidden.length >= 2 && hidden.length <= 3) {
      lineup = { ...lineup, players: lineup.players.map((p) => ({ ...p, hidden: hidden.includes(p.name) })) };
      next.list_items = hidden.map((h) => ({ answer: h, accepted: [h.split(' ').at(-1)!].filter((x) => x !== h) }));
      next.answer = hidden.join(', ');
    } else {
      // bez valjanog izbora skrivenih igrača odgovor ostaje isti (postava i tekst ne smiju se razići)
      next.answer = q.answer;
      next.list_items = q.list_items;
    }
  }
  // nabrajanje / Damoklov mač: novi popis stavki ako ga je AI dao
  if ((q.format === 'Nabrajanje' || q.format === 'Damoklov mač') && (out.items?.filter((x) => x.trim()).length ?? 0) >= 2) {
    next.list_items = out.items!.filter((x) => x.trim()).map((a) => ({ answer: a.trim(), accepted: [] }));
    next.answer = next.list_items.map((x) => x.answer).join(', ');
  }
  // karijera: ako je AI promijenio igrača, tablicu (klubovi, nastupi, golovi, reprezentacija) uzmi s Wikipedije
  if (q.format === 'Karijera' && normalize(next.answer) !== normalize(q.answer)) {
    const c = await wikiCareer(next.answer).catch(() => null);
    if (!c) return { action: 'keep', note: `Nisam našao karijeru za „${next.answer}” na Wikipediji, pitanje je ostalo isto.`, before, after: before, rejected: true };
    next.prompt = careerPrompt(c);
  }
  // nova verzija prolazi istu provjeru činjenica kao generator
  const [f] = await factCheck([{ ...next, format: q.format, list_items: next.list_items, lineup }]);
  if (f?.verdict === 'netocno') return { action: 'keep', note: `Prerada nije prošla provjeru činjenica (${f.problem}) – pitanje je ostalo isto.`, before, after: before, rejected: true };
  if (f?.verdict === 'ispravljeno') {
    next.prompt = f.prompt || next.prompt;
    next.answer = f.answer || next.answer;
    next.explanation = f.explanation || next.explanation;
  }
  let [quality] = await rateQuestions([{ ...next, format: q.format }]);
  // brzi model ne provjerava činjenice pouzdano: ako je jača provjera prošla, njegovo "sumnjivo" ne vrijedi
  if (f && quality?.verdict === 'sumnjivo') quality = { ...quality, verdict: 'ok', note: 'Činjenice potvrdila jača provjera.' };
  const r = await aiChange(q, {
    kind: 'edit',
    note: out.note,
    source,
    previous: snapshot(q),
    patch: {
      ...next,
      ...(q.format === 'Postava' ? { lineup } : {}),
      quality: quality ?? q.quality ?? null,
      // prijavljeno pitanje se nakon (odobrenog) popravka vraća u trening; nacrt ostaje nacrt
      ...(q.status === 'flagged' ? { status: 'active' } : {}),
    },
  });
  return { action: 'rewrite', note: out.note, before, after: { prompt: next.prompt, answer: next.answer, format: q.format }, proposed: r === 'proposed', quality: quality ?? null };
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
    const r = await aiEditQuestion(questionId, feedback, 'flag');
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

/**
 * AI urednik s pretragom weba: smije potražiti činjenice (najviše 3 pretrage) prije nego preradi pitanje.
 * Odgovor je JSON između <odluka> i </odluka>.
 */
async function editWithWeb(q: Question, feedback: string, system: string): Promise<AiOut> {
  // pretraga weba je najskuplji dio – samo kad uputa traži provjeru, izvor ili nešto aktualno
  const web = /provjer|izvor|toč|netoč|kriv|vijest|pretra|web|aktualn|danas|ove godine|sezon|202[4-9]/i.test(feedback);
  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `Pitanje [${q.format}]:
${q.prompt}
${q.options?.length ? `Opcije: ${q.options.join(' | ')} (točna: ${q.correct_option})\n` : ''}${q.format === 'Asocijacija' && q.list_items?.length ? `Rješenja stupaca A–D: ${q.list_items.map((x) => x.answer).join(' | ')}\n` : ''}${q.format === 'Postava' && (q as Question & { lineup?: Lineup | null }).lineup ? `Postava (${(q as Question & { lineup?: Lineup }).lineup!.title ?? ''}): ${(q as Question & { lineup?: Lineup }).lineup!.players.map((p) => `${p.number ?? '?'} ${p.name}${p.hidden ? ' [skriven]' : ''}`).join(', ')}\n` : ''}${(q.format === 'Nabrajanje' || q.format === 'Damoklov mač') && q.list_items?.length ? `Stavke: ${q.list_items.map((x) => x.answer).join(' | ')}\n` : ''}Odgovor: ${q.answer}
Varijante: ${q.accepted.join(', ') || '–'}
Objašnjenje: ${q.explanation ?? '–'}
Izvor: ${q.source_url ?? '–'}

Povratna informacija:
${feedback}

${web ? 'Ako trebaš provjeriti ili pronaći činjenicu, pretraži web (najviše 2 pretrage).' : 'Radi iz svog znanja; ne izmišljaj činjenice.'} VRSTA PITANJA (${q.format}) SE NE MIJENJA. ${q.format === 'Postava' ? 'Kod Postave pitanje ostaje "tko nedostaje u postavi": smiješ promijeniti tekst i izabrati koje igrače skrivamo – u "hidden" vrati imena 2–3 igrača iz postave (točno kako pišu), izbalansirano: barem jedan lakši i jedan teži.' : ''} ${q.format === 'Nabrajanje' || q.format === 'Damoklov mač' ? 'Ako mijenjaš popis, u "items" vrati cijeli novi popis stavki.' : ''} ${q.format === 'Asocijacija' ? 'Kod Asocijacije zadrži zapis "A: pojam · pojam · pojam · pojam" (4 stupca po 4 pojma) i u "solutions" vrati 4 rješenja stupaca A–D (i kad ih ne mijenjaš).' : ''} ${q.format === 'Karijera' ? 'Kod Karijere ne pišeš tablicu: ako mijenjaš igrača, samo promijeni "answer" (tablicu aplikacija uzme s Wikipedije).' : ''}
Na kraju vrati SAMO JSON između <odluka> i </odluka>:
{"action": "rewrite|archive|keep", "note": "jedna rečenica: što si napravio i zašto", "prompt": "...", "answer": "...", "accepted": [], "explanation": "...", "options": [], "correct_option": -1, "solutions": [], "hidden": [], "items": []}
(kod keep/archive ponovi staro pitanje; options i correct_option samo za ABC)`,
    },
  ];
  let text = '';
  for (let turn = 0; turn < 3; turn++) {
    const res = await ai()
      .messages.stream({
        model: MODELS.extract,
        max_tokens: 16000,
        system,
        messages,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'low' },
        ...(web ? { tools: [{ type: 'web_search_20250305' as const, name: 'web_search' as const, max_uses: 2 }] } : {}),
      })
      .finalMessage();
    text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content });
  }
  const raw = text.match(/<odluka>([\s\S]*?)<\/odluka>/)?.[1] ?? text.match(/\{[\s\S]*\}/)?.[0];
  if (!raw) throw new Error('AI nije vratio odluku.');
  const o = JSON.parse(raw) as Partial<AiOut>;
  return {
    action: o.action === 'rewrite' || o.action === 'archive' ? o.action : 'keep',
    note: String(o.note ?? ''),
    prompt: String(o.prompt ?? q.prompt),
    answer: String(o.answer ?? q.answer),
    accepted: Array.isArray(o.accepted) ? o.accepted.map(String) : [],
    explanation: String(o.explanation ?? q.explanation ?? ''),
    options: Array.isArray(o.options) ? o.options.map(String) : [],
    correct_option: typeof o.correct_option === 'number' ? o.correct_option : -1,
    solutions: Array.isArray(o.solutions) ? o.solutions.map(String) : undefined,
    hidden: Array.isArray(o.hidden) ? o.hidden.map(String) : undefined,
    items: Array.isArray(o.items) ? o.items.map(String) : undefined,
  };
}
