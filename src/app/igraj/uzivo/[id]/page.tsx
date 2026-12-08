import { notFound, redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { anyPlays, getDuel } from '@/lib/duels';
import { playHref as hrefFor } from '@/lib/games';
import { channelName } from '@/lib/live';
import { createAdminClient } from '@/lib/supabase/admin';
import { Lobby } from './Lobby';

export const dynamic = 'force-dynamic';

export default async function Uzivo({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  const playHref = `${hrefFor(d.kind, id)}?uzivo=1`;
  const mine = (await anyPlays(d)).find((p) => p.user_id === profile.id);
  // već igra ili igra više nije uživo → ravno u igru / rezultat
  if (mine?.finished_at || d.status === 'done') redirect(`/igre/${id}`);
  if (!d.live) redirect(playHref.replace('?uzivo=1', ''));
  const other = d.challenger === profile.id ? d.opponent : d.challenger;
  const { data: people } = await createAdminClient().from('profiles').select('id,display_name').in('id', [profile.id, other ?? profile.id]);
  const name = (uid: string | null) => people?.find((p) => p.id === uid)?.display_name ?? '?';
  return (
    <Lobby
      duelId={id}
      kind={d.kind}
      channel={channelName('duel', id)}
      teamChannel={profile.team_id ? channelName('team', profile.team_id) : null}
      me={{ id: profile.id, name: profile.display_name }}
      opp={{ id: other ?? '', name: name(other) }}
      host={d.challenger === profile.id}
      startAt={d.live_start_at ?? null}
      playHref={playHref}
    />
  );
}
