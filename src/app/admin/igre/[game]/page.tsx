import { notFound } from 'next/navigation';
import { Pager } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { CONTENT, isContentGame } from '@/lib/game-content';
import { createAdminClient } from '@/lib/supabase/admin';
import { PageHeader } from '../../_components/ui';
import { AddContent } from './AddContent';
import { ItemList } from './ItemList';
import { BingoReview } from './BingoReview';
import { VerifyBingo } from '../Calibrate';
import { bingoV2 } from '@/lib/bingo';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const PER = 50;
type Status = 'draft' | 'active' | 'archived';

export default async function SadrzajIgre({ params, searchParams }: { params: Promise<{ game: string }>; searchParams: Promise<{ status?: string; tezina?: string; q?: string; str?: string }> }) {
  await requireAdmin();
  const { game } = await params;
  if (!isContentGame(game)) notFound();
  const sp = await searchParams;
  const spec = CONTENT[game];
  const db = createAdminClient();
  const count = (st: Status) => db.from('game_items').select('id', { count: 'exact', head: true }).eq('game', game).eq('status', st);
  const [{ count: drafts }, { count: active }, { count: archived }] = await Promise.all([count('draft'), count('active'), count('archived')]);
  const status: Status = sp.status === 'draft' || sp.status === 'active' || sp.status === 'archived' ? sp.status : drafts ? 'draft' : 'active';
  const diff = [1, 2, 3].includes(Number(sp.tezina)) ? Number(sp.tezina) : 0;
  const q = (sp.q ?? '').trim().slice(0, 60);
  const page = Math.max(0, Number(sp.str ?? 0) || 0);

  let query = db.from('game_items').select('id,payload,status,difficulty,source', { count: 'exact' }).eq('game', game).eq('status', status).order('id', { ascending: false }).range(page * PER, page * PER + PER - 1);
  if (diff) query = query.eq('difficulty', diff);
  if (q) query = query.ilike('search', `%${q.toLowerCase().replace(/[%_]/g, '')}%`);
  const [{ data, count: total }, { data: bingoAll }] = await Promise.all([
    query,
    game === 'bingo' ? db.from('game_items').select('id,payload').eq('game', 'bingo').neq('status', 'archived') : Promise.resolve({ data: [] as { id: number; payload: unknown }[] }),
  ]);
  const bingoV2Count = (bingoAll ?? []).filter((r) => bingoV2(r.payload as Record<string, unknown>)).length;
  const bingoLeft = (bingoAll ?? []).filter((r) => { const p = r.payload as { v?: number; checked_at?: string }; return p.v !== 2 && !p.checked_at; }).length;
  const reviewRows = (bingoAll ?? [])
    .filter((r) => (r.payload as { review?: unknown }).review && (r.payload as { v?: number }).v !== 2)
    .map((r) => {
      const p = r.payload as { name: string; review: { reason: string; title?: string | null; wiki?: string[] | null; wikidata?: string[] | null; tags?: string[] | null } };
      return { id: r.id as number, name: p.name, reason: p.review.reason, title: p.review.title ?? null, wiki: p.review.wiki ?? null, wikidata: p.review.wikidata ?? null, tags: p.review.tags ?? null };
    });
  const items = (data ?? []).map((r) => {
    const pv = spec.preview(r.payload as Record<string, unknown>);
    return { id: r.id as number, status: r.status as Status, difficulty: r.difficulty as number, source: r.source as string, title: pv.title, sub: pv.sub ?? '' };
  });
  const showDiff = game !== 'visanize' && game !== 'bingo';
  const href = (p: number) => {
    const u = new URLSearchParams({ status });
    if (diff) u.set('tezina', String(diff));
    if (q) u.set('q', q);
    if (p) u.set('str', String(p));
    return `/admin/igre/${game}?${u.toString()}`;
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader back={{ href: '/admin/igre', label: 'Sadržaj igara' }} title={`${spec.icon} ${spec.label}`} description={spec.what} />
      {game === 'bingo' && <VerifyBingo left={bingoLeft} v2={bingoV2Count} />}
      {game === 'bingo' && <BingoReview rows={reviewRows} />}
      <AddContent game={game} showDiff={showDiff} />
      <ItemList
        game={game}
        items={items}
        showDiff={showDiff}
        status={status}
        diff={diff}
        q={q}
        counts={{ draft: drafts ?? 0, active: active ?? 0, archived: archived ?? 0 }}
        base={`/admin/igre/${game}`}
        total={total ?? 0}
      />
      <Pager page={page} total={total ?? 0} perPage={PER} href={href} />
    </div>
  );
}
