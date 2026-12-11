import { notFound, redirect } from 'next/navigation';
import { requireMember } from '@/lib/auth';
import { duelPlays, getDuel } from '@/lib/duels';
import { LiveBar } from '@/components/LiveBar';
import { createAdminClient } from '@/lib/supabase/admin';
import { SixtyFlow } from './SixtyFlow';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export default async function Sezdeset({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ uzivo?: string; kreni?: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const d = await getDuel(id);
  if (!d || d.kind !== 'sezdeset' || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  const sp = await searchParams;
  if (d.live && sp.uzivo !== '1' && !(await duelPlays(id)).some((p) => p.user_id === profile.id)) redirect(`/igraj/uzivo/${id}`);
  // tema je upravo odabrana → sat kreće odmah (bez uvoda)
  const chose = sp.kreni === '1' && d.challenger === profile.id && Date.now() - new Date(d.created_at).getTime() < 120000;
  const live = !!d.live && sp.uzivo === '1';
  const other = d.challenger === profile.id ? d.opponent : d.challenger;
  const oppName = live && other ? (await createAdminClient().from('profiles').select('display_name').eq('id', other).maybeSingle()).data?.display_name ?? 'Protivnik' : '';
  return (
    <>
      <SixtyFlow duelId={id} solo={!!d.solo} autoStart={live || chose} />
      {/* 60 sekundi: protivnikovi bodovi znaju se tek kad AI ocijeni, pa traka pokazuje stanje i rezultat na kraju */}
      {live && other && <LiveBar duelId={id} opponent={oppName} floating scoreAtEnd />}
    </>
  );
}
