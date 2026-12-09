import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { CONTENT, isContentGame, keyOf } from '@/lib/game-content';
import { createAdminClient } from '@/lib/supabase/admin';
import { PageHeader } from '../../_components/ui';
import { AddContent } from './AddContent';
import { ItemList } from './ItemList';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export default async function SadrzajIgre({ params }: { params: Promise<{ game: string }> }) {
  await requireAdmin();
  const { game } = await params;
  if (!isContentGame(game)) notFound();
  const spec = CONTENT[game];
  const { data } = await createAdminClient().from('game_items').select('id,payload,status,difficulty,source,created_at').eq('game', game).order('id', { ascending: false }).limit(5000);
  const items = (data ?? []).map((r) => {
    const pv = spec.preview(r.payload as Record<string, unknown>);
    return { id: r.id as number, status: r.status as 'active' | 'draft' | 'archived', difficulty: r.difficulty as number, source: r.source as string, title: pv.title, sub: pv.sub ?? '', key: keyOf(game, r.payload as Record<string, unknown>) };
  });
  return (
    <div className="flex flex-col gap-8">
      <PageHeader back={{ href: '/admin/igre', label: 'Sadržaj igara' }} title={`${spec.icon} ${spec.label}`} description={spec.what} />
      <AddContent game={game} existingTitles={items.filter((i) => i.status !== 'archived').map((i) => i.title)} existingKeys={items.map((i) => i.key)} showDiff={game !== 'visanize' && game !== 'bingo'} />
      <ItemList game={game} items={items} showDiff={game !== 'visanize' && game !== 'bingo'} />
    </div>
  );
}
