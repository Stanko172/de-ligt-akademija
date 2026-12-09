import Link from 'next/link';
import { Pager } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { bingoUnchecked, pendingCalibration } from '@/lib/calibrate';
import { CONTENT, CONTENT_GAMES, isContentGame } from '@/lib/game-content';
import { isAutoCalibrate } from '@/lib/settings';
import { createAdminClient } from '@/lib/supabase/admin';
import { PageHeader, SectionTitle } from '../_components/ui';
import { SwitchCard } from '../_components/SwitchCard';
import { Calibrate } from '../igre/Calibrate';
import { BingoReview } from '../igre/[game]/BingoReview';
import { toggleAutoCalibrate } from '../igre/actions';
import { AiGenerate } from './AiGenerate';
import { AutoVerify } from './AutoVerify';
import { DraftReview, type DraftRow } from './DraftReview';

export const dynamic = 'force-dynamic';
// generiranje i provjera Bingo igrača idu kroz server akcije ove stranice
export const maxDuration = 300;

const PER = 50;
const chip = (on: boolean) => `inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13.5px] font-semibold transition-colors ${on ? 'border-text bg-surface-2 text-text' : 'border-line text-text-soft hover:bg-surface-2'}`;

/** AI za igre: generiranje sadržaja, sve što čeka pregled (skice svih igara, Bingo igrači) i AI procjena težine. */
export default async function AiIgre({ searchParams }: { searchParams: Promise<{ igra?: string; str?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const game = sp.igra && isContentGame(sp.igra) ? sp.igra : '';
  const page = Math.max(0, Number(sp.str ?? 0) || 0);
  const db = createAdminClient();

  let q = db.from('game_items').select('id,game,payload,source', { count: 'exact' }).eq('status', 'draft').order('id', { ascending: false }).range(page * PER, page * PER + PER - 1);
  if (game) q = q.eq('game', game);
  const [{ data, count }, { data: allDrafts }, unchecked, { data: bingoAll }, calib, autoCalib] = await Promise.all([
    q,
    db.from('game_items').select('game').eq('status', 'draft').limit(10000),
    bingoUnchecked(),
    db.from('game_items').select('id,payload').eq('game', 'bingo').neq('status', 'archived'),
    pendingCalibration(),
    isAutoCalibrate(),
  ]);

  const perGame = new Map<string, number>();
  for (const r of allDrafts ?? []) perGame.set(r.game, (perGame.get(r.game) ?? 0) + 1);

  const reviewRows = (bingoAll ?? [])
    .filter((r) => (r.payload as { review?: unknown }).review && (r.payload as { v?: number }).v !== 2)
    .map((r) => {
      const p = r.payload as { name: string; review: { reason: string; title?: string | null; wiki?: string[] | null; wikidata?: string[] | null; tags?: string[] | null } };
      return { id: r.id as number, name: p.name, reason: p.review.reason, title: p.review.title ?? null, wiki: p.review.wiki ?? null, wikidata: p.review.wikidata ?? null, tags: p.review.tags ?? null };
    });

  const rows: DraftRow[] = (data ?? []).map((r) => {
    const g = r.game as keyof typeof CONTENT;
    const spec = CONTENT[g];
    const pl = r.payload as Record<string, unknown> & { v?: number; review?: unknown; checked_at?: string };
    const pv = spec.preview(pl);
    const blocked = g === 'bingo' && pl.v !== 2 ? (pl.review ? 'na pregledu podataka (gore)' : 'čeka provjeru s Wikipedije') : undefined;
    return { id: r.id as number, game: g, gameLabel: spec.label, icon: spec.icon, title: pv.title, sub: pv.sub ?? '', source: r.source as string, blocked };
  });

  const href = (p: { igra?: string; str?: number }) => {
    const u = new URLSearchParams();
    const g = p.igra ?? game;
    if (g) u.set('igra', g);
    if (p.str) u.set('str', String(p.str));
    const s = u.toString();
    return `/admin/ai-igre${s ? `?${s}` : ''}`;
  };
  const totalDrafts = (allDrafts ?? []).length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="AI za igre"
        description={<>Novi sadržaj za igre i sve što čeka tvoj pregled. Ništa ne ide u igru dok ga ne objaviš. Sadržaj koji Claude doda iz tvog chata također stiže ovdje.</>}
      />
      <AiGenerate />

      <section className="flex flex-col gap-4">
        <SectionTitle count={totalDrafts + reviewRows.length}>Za pregled</SectionTitle>
        <AutoVerify left={unchecked.length} />
        <BingoReview rows={reviewRows} />
        <nav aria-label="Igra" className="flex flex-wrap gap-1.5">
          <Link href={href({ igra: '' })} aria-current={!game ? 'page' : undefined} className={chip(!game)}>Sve <span className="tabular-nums text-muted">{totalDrafts}</span></Link>
          {CONTENT_GAMES.filter((g) => perGame.get(g)).map((g) => (
            <Link key={g} href={`/admin/ai-igre?igra=${g}`} aria-current={game === g ? 'page' : undefined} className={chip(game === g)}>
              {CONTENT[g].icon} {CONTENT[g].label} <span className="tabular-nums text-muted">{perGame.get(g)}</span>
            </Link>
          ))}
        </nav>
        <DraftReview rows={rows} />
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => href({ str: p })} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Težina sadržaja</SectionTitle>
        <Calibrate pending={calib} />
        <SwitchCard
          initial={autoCalib}
          title="Dnevna AI procjena"
          onText="Svaki dan navečer AI sam procijeni težinu novog sadržaja (troši AI tokene)."
          offText="Ne pokreće se sama. Procjenu pokreneš gumbom iznad kad hoćeš."
          action={toggleAutoCalibrate}
        />
      </section>
    </div>
  );
}
