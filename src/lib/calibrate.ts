import 'server-only';
import { askJson, MODELS } from './ai';
import { BINGO_CATS, bingoTags } from './bingo';
import { BASE_SKILL } from './skill';
import { createAdminClient } from './supabase/admin';

/**
 * AI procjena početne težine: koliki postotak iskusnih kvizaša bi ovo znao.
 * Iz postotka p slijedi težina na ljestvici razine (p = 50 % → 1100). Kasnije je odgovori igrača sami ispravljaju.
 */
const AUDIENCE = `Publika: iskusni igrači pub-kvizova iz Hrvatske i BiH (ekipe koje redovito igraju nogometne kvizove) i ljudi koji podrobno prate nogomet od 1990-ih do danas – europske lige, LP, SP/EP, HNL, regionalni igrači.
Nisu povremeni navijači: opće poznate stvari (tko je osvojio SP 2018., gdje igra Modrić) zna praktički svatko od njih.`;

const ratingFromP = (p: number) => {
  const x = Math.max(0.02, Math.min(0.98, p));
  return Math.round(BASE_SKILL - 400 * Math.log10(x / (1 - x)));
};
export const questionBand = (r: number) => (r < 850 ? 1 : r < 1000 ? 2 : r < 1150 ? 3 : r < 1300 ? 4 : 5);
export const itemBand = (r: number) => (r < 1000 ? 1 : r < 1200 ? 2 : 3);

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'p'], properties: { id: { type: 'integer' }, p: { type: 'number' } } } } },
};

const GAME_TASK: Record<string, string> = {
  uljez: 'Igra „Uljez”: od 4 pojma igrač u 15 sekundi mora naći onaj koji ne pripada. p = vjerojatnost da ga nađe.',
  redoslijed: 'Igra „Redoslijed”: igrač slaže 4 događaja po vremenu. p = vjerojatnost da ovaj događaj smjesti na pravo mjesto (koliko dobro zna kad se dogodio).',
  veze: 'Igra „Veze”: 16 pojmova u 4 skupine, najviše 4 greške. p = očekivani udio skupina koje će pronaći (0–1).',
  bingo: 'Igra „Bingo”: igrač vidi ime nogometaša i mora znati njegove klubove, reprezentaciju i trofeje. p = vjerojatnost da ga točno smjesti (koliko je poznat i koliko mu je karijera poznata).',
  lanac: 'Igra „Lanac”: igrač u 2 minute povezuje start i cilj preko suigrača. p = vjerojatnost da spoji lanac.',
};

function describeItem(game: string, p: Record<string, unknown>) {
  if (game === 'uljez') return `${(p.options as string[]).join(' | ')} → uljez: ${(p.options as string[])[p.odd as number]} (${p.why})`;
  if (game === 'redoslijed') return `${p.label} (${p.year})`;
  if (game === 'veze') return (p.groups as { name: string; items: string[] }[]).map((g) => `${g.name}: ${g.items.join(', ')}`).join(' / ');
  if (game === 'bingo') return `${p.name} – ${bingoTags(p).map((t) => BINGO_CATS.find((c) => c.key === t)?.label ?? t).join(', ')}`;
  if (game === 'lanac') return `${p.start} → ${p.target} (primjer: ${(p.path as string[]).join(' → ')})`;
  return JSON.stringify(p);
}

/** Koliko sadržaja još čeka AI procjenu težine. */
export async function pendingCalibration() {
  const db = createAdminClient();
  const [{ count: q }, { count: g }] = await Promise.all([
    db.from('questions').select('id', { count: 'exact', head: true }).in('status', ['active', 'draft']).is('rating', null),
    db.from('game_items').select('id', { count: 'exact', head: true }).neq('game', 'visanize').in('status', ['active', 'draft']).is('rating', null),
  ]);
  return { questions: q ?? 0, items: g ?? 0 };
}

/** Jedna serija (do 25): prvo pitanja, pa sadržaj igara. Vraća koliko je obrađeno (0 = gotovo). */
export async function calibrateBatch(): Promise<{ done: number; kind: 'q' | 'g' | null }> {
  const db = createAdminClient();
  const { data: qs } = await db
    .from('questions')
    .select('id,prompt,answer,format,options,correct_option,list_items,difficulty')
    .in('status', ['active', 'draft'])
    .is('rating', null)
    .order('id')
    .limit(25);
  if (qs?.length) {
    const r = await askJson<{ items: { id: number; p: number }[] }>({
      model: MODELS.extract,
      maxTokens: 3000,
      schema: SCHEMA,
      system: `Procjenjuješ težinu kviz-pitanja o nogometu.\n${AUDIENCE}\nZa svako pitanje procijeni p = udio takvih igrača koji bi točno odgovorio (0.02–0.98). Budi realan: većina pitanja za njih je lakša nego za prosječnu osobu, ali opskurni detalji, manje poznati sudionici i točne brojke su teški. ABC pitanja imaju i pogađanje (najmanje ~0.3).`,
      content: qs
        .map((q) => {
          const extra = q.format === 'ABC' && Array.isArray(q.options) ? ` | ponuđeno: ${(q.options as string[]).join(' / ')}` : Array.isArray(q.list_items) ? ` | stavki: ${(q.list_items as unknown[]).length}` : '';
          return `#${q.id} [${q.format}] ${String(q.prompt).replace(/\s+/g, ' ').slice(0, 500)} → ${String(q.answer).slice(0, 120)}${extra}`;
        })
        .join('\n'),
    });
    const byId = new Map(r.items.map((x) => [x.id, x.p]));
    await Promise.all(
      qs.map((q) => {
        const p = byId.get(q.id);
        const rating = p == null ? 1000 + ((q.difficulty ?? 3) - 3) * 150 : ratingFromP(p);
        return db.from('questions').update({ rating, difficulty: questionBand(rating) }).eq('id', q.id).is('rating', null);
      }),
    );
    return { done: qs.length, kind: 'q' };
  }

  const { data: first } = await db.from('game_items').select('game').neq('game', 'visanize').in('status', ['active', 'draft']).is('rating', null).limit(1).maybeSingle();
  if (!first) return { done: 0, kind: null };
  const game = first.game as string;
  const { data: items } = await db.from('game_items').select('id,payload,difficulty').eq('game', game).in('status', ['active', 'draft']).is('rating', null).order('id').limit(game === 'veze' ? 10 : 30);
  if (!items?.length) return { done: 0, kind: null };
  const r = await askJson<{ items: { id: number; p: number }[] }>({
    model: MODELS.extract,
    maxTokens: 3000,
    schema: SCHEMA,
    system: `Procjenjuješ težinu sadržaja za nogometnu igru.\n${AUDIENCE}\n${GAME_TASK[game] ?? ''}\nZa svaku stavku vrati p (0.02–0.98).`,
    content: items.map((i) => `#${i.id} ${describeItem(game, i.payload as Record<string, unknown>)}`).join('\n'),
  });
  const byId = new Map(r.items.map((x) => [x.id, x.p]));
  await Promise.all(
    items.map((i) => {
      const p = byId.get(i.id);
      const rating = p == null ? 950 + ((i.difficulty ?? 2) - 2) * 150 : ratingFromP(p);
      return db.from('game_items').update({ rating, difficulty: itemBand(rating) }).eq('id', i.id).is('rating', null);
    }),
  );
  return { done: items.length, kind: 'g' };
}

/** Dopuna Bingo igrača proširenim podacima (više klubova, lige). Vraća koliko je obrađeno (0 = gotovo). */
export async function enrichBingoBatch(): Promise<{ done: number; left: number }> {
  const { CONTENT } = await import('./game-content');
  const { bingoV2 } = await import('./bingo');
  const db = createAdminClient();
  const { data: all } = await db.from('game_items').select('id,payload').eq('game', 'bingo').neq('status', 'archived').order('id');
  const todo = (all ?? []).filter((r) => !bingoV2(r.payload as Record<string, unknown>) && !(r.payload as { skip?: boolean }).skip);
  if (!todo.length) return { done: 0, left: 0 };
  const batch = todo.slice(0, 15);
  const spec = CONTENT.bingo;
  const r = await askJson<{ items: (Record<string, unknown> & { id: number; sure: boolean })[] }>({
    model: MODELS.extract,
    maxTokens: 6000,
    thinking: 'on',
    schema: {
      type: 'object', additionalProperties: false, required: ['items'],
      properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'sure', 'nat', 'clubs', 'leagues', 'trophies', 'pos'], properties: { id: { type: 'integer' }, sure: { type: 'boolean' }, nat: { type: 'string' }, clubs: { type: 'array', items: { type: 'string' } }, leagues: { type: 'array', items: { type: 'string' } }, trophies: { type: 'array', items: { type: 'string' } }, pos: { type: 'string' } } } } },
    },
    system: `Dopunjavaš podatke o nogometašima za igru Bingo. Format i pravila:\n${spec.format}\n${spec.rules.map((x) => `- ${x}`).join('\n')}\nZa svakog igrača navedi CIJELU karijeru (seniorski klubovi i lige, uključujući posudbe sa službenim nastupima), stanje zaključno s 2025. sure=false ako nisi siguran za cijelu karijeru.`,
    content: batch.map((b) => `#${b.id} ${(b.payload as { name: string }).name}`).join('\n'),
  });
  const byId = new Map(r.items.map((x) => [x.id, x]));
  await Promise.all(batch.map(async (b) => {
    const name = (b.payload as { name: string }).name;
    const got = byId.get(b.id);
    if (!got || !got.sure) return db.from('game_items').update({ payload: { ...(b.payload as object), skip: true } }).eq('id', b.id);
    const parsed = spec.parse({ ...got, name });
    if (typeof parsed === 'string') return db.from('game_items').update({ payload: { ...(b.payload as object), skip: true } }).eq('id', b.id);
    return db.from('game_items').update({ payload: parsed.payload }).eq('id', b.id);
  }));
  return { done: batch.length, left: todo.length - batch.length };
}
