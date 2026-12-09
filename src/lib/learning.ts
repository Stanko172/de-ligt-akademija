import 'server-only';
import { askJson, hasAi, MODELS } from './ai';
import { FLAG_LABELS, type FlagReason } from './flags';
import { RECIPE } from './recipe';
import { createAdminClient } from './supabase/admin';

/** Najviše aktivnih naučenih pravila u AI pamćenju. */
export const MAX_RULES = 100;

export type FeedbackSource = 'flag' | 'admin_ai' | 'admin_edit' | 'admin_remove' | 'ai_factcheck' | 'ai_editor';

type Snap = { prompt?: string; answer?: string; format?: string } | null;

/** Zapamti jednu povratnu informaciju o pitanju. Nikad ne ruši glavnu radnju. */
export async function recordFeedback(f: {
  source: FeedbackSource;
  questionId?: number | null;
  userId?: string | null;
  reason?: string | null;
  note?: string | null;
  before?: Snap;
  after?: Snap;
  aiAction?: string | null;
}) {
  try {
    await createAdminClient().from('ai_feedback').insert({
      source: f.source,
      question_id: f.questionId ?? null,
      user_id: f.userId ?? null,
      reason: f.reason ?? null,
      note: f.note ?? null,
      before: f.before ?? null,
      after: f.after ?? null,
      ai_action: f.aiAction ?? null,
    });
  } catch (e) {
    console.error('Povratna informacija nije spremljena', e);
  }
}

/** Naučena pravila kao tekst koji se dodaje uz recept u svakom AI koraku. */
export async function learnedRules(): Promise<string> {
  try {
    const { data } = await createAdminClient().from('ai_rules').select('rule').eq('status', 'active').order('id');
    if (!data?.length) return '';
    return `\n\nNAUČENO IZ POVRATNIH INFORMACIJA EKIPE (jednako važno kao recept; kod sukoba vrijedi ovo):\n${data.map((r) => `- ${r.rule}`).join('\n')}`;
  } catch {
    return '';
  }
}

/** Recept + naučena pravila: ono što svaki AI korak treba znati o ukusu ekipe. */
export async function fullRecipe() {
  return RECIPE + (await learnedRules());
}

const SOURCE_LABEL: Record<FeedbackSource, string> = {
  flag: 'Prijava iz treninga',
  admin_ai: 'Admin je tražio od AI-ja',
  admin_edit: 'Admin je ručno izmijenio',
  admin_remove: 'Admin je maknuo/izbrisao pitanje',
  ai_factcheck: 'Generator – provjera činjenica',
  ai_editor: 'Generator – AI urednik',
};

function describe(f: { source: FeedbackSource; reason: string | null; note: string | null; before: Snap; after: Snap; ai_action: string | null }) {
  const why = [f.reason ? FLAG_LABELS[f.reason as FlagReason] ?? f.reason : null, f.note ? `"${f.note}"` : null].filter(Boolean).join(' – ');
  const b = f.before ? `PRIJE: ${f.before.prompt} → ${f.before.answer}` : '';
  const a = f.after && (f.after.prompt !== f.before?.prompt || f.after.answer !== f.before?.answer) ? `\nPOSLIJE: ${f.after.prompt} → ${f.after.answer}` : '';
  return `[${SOURCE_LABEL[f.source]}]${why ? ` ${why}` : ''}${f.ai_action ? ` (AI: ${f.ai_action})` : ''}\n${b}${a}`;
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['rules', 'summary'],
  properties: {
    rules: { type: 'array', items: { type: 'string' }, description: `cijeli novi popis naučenih pravila, kratko i konkretno, najviše ${MAX_RULES}` },
    summary: { type: 'string', description: 'jedna rečenica: što je novo naučeno' },
  },
};

/**
 * Iz novih povratnih informacija izvuci pravila. AI dobije postojeća pravila, odbačena pravila (admin ih je maknuo – ne vraćaj ih)
 * i nove primjere, pa vrati ažurirani popis. Pokreće se prije svakog generiranja i na zahtjev admina.
 */
export async function learnFromFeedback(): Promise<{ learned: number; summary: string } | null> {
  if (!hasAi()) return null;
  const admin = createAdminClient();
  const { data: fresh } = await admin
    .from('ai_feedback')
    .select('id,source,reason,note,before,after,ai_action')
    .is('processed_at', null)
    .order('created_at')
    .limit(120);
  if (!fresh?.length) return { learned: 0, summary: 'Nema novih povratnih informacija.' };

  const [{ data: active }, { data: rejected }] = await Promise.all([
    admin.from('ai_rules').select('id,rule').eq('status', 'active').order('id'),
    admin.from('ai_rules').select('rule').eq('status', 'rejected').order('id', { ascending: false }).limit(40),
  ]);

  const out = await askJson<{ rules: string[]; summary: string }>({
    model: MODELS.extract,
    schema: SCHEMA,
    thinking: 'on',
    maxTokens: 16000,
    system: `Ti održavaš popis pravila o tome kakva pitanja za nogometni pub kviz ova ekipa voli. Osnovni recept je ispod i on ostaje; ti vodiš DODATNA naučena pravila.
Iz novih povratnih informacija izvuci opće pouke (ne pojedinačne ispravke činjenica). Spoji slična pravila, izbaci zastarjela ako ih nova opovrgavaju, ne ponavljaj ono što recept već kaže.
Svako pravilo: jedna kratka rečenica na hrvatskom, konkretna, po mogućnosti s primjerom u zagradi.
Bilješke s oznakom "Generator – …" su automatske (vlastite greške i prerade generatora). One vrijede manje od ekipe i admina: iz njih izvuci pravilo samo kad se obrazac ponavlja (npr. ista vrsta činjenične greške ili isti razlog zašto je pitanje prelagano), i piši ga kao uputu piscu pitanja (npr. "Kod pitanja o stadionima provjeri gdje se utakmica igrala").
Ne donosi pravila koja ukidaju ili sužavaju formate koje recept izričito traži (npr. grbove srednje poznatih klubova uz samo "Čiji je ovo grb?") – to je odluka admina.
Ako nove informacije ne donose ništa novo, vrati postojeća pravila nepromijenjena.

${RECIPE}`,
    content: `POSTOJEĆA NAUČENA PRAVILA:
${active?.length ? active.map((r) => `- ${r.rule}`).join('\n') : '(još nema)'}

ADMIN JE ODBACIO OVA PRAVILA (ne vraćaj ih):
${rejected?.length ? rejected.map((r) => `- ${r.rule}`).join('\n') : '(nema)'}

NOVE POVRATNE INFORMACIJE:
${fresh.map((f) => describe(f as never)).join('\n\n')}`,
  });

  const rules = out.rules.map((r) => r.trim()).filter(Boolean).slice(0, MAX_RULES);
  const oldSet = new Set((active ?? []).map((r) => r.rule));
  const changed = rules.length !== oldSet.size || rules.some((r) => !oldSet.has(r));
  if (changed) {
    if (active?.length) await admin.from('ai_rules').update({ status: 'replaced' }).in('id', active.map((r) => r.id));
    if (rules.length) await admin.from('ai_rules').insert(rules.map((rule) => ({ rule })));
  }
  await admin.from('ai_feedback').update({ processed_at: new Date().toISOString() }).in('id', fresh.map((f) => f.id));
  const result = { learned: fresh.length, summary: changed ? out.summary : 'Pravila su ostala ista.' };
  // zadnje učenje se pamti da ga AI pamćenje može prikazati
  await admin.from('app_settings').upsert({ key: 'last_learning', value: { ...result, at: new Date().toISOString() }, updated_at: new Date().toISOString() });
  return result;
}
