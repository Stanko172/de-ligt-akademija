import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlayerCard } from '@/components/PlayerCard';
import { requireMember } from '@/lib/auth';
import { playerHex } from '@/lib/hexagon-server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Kartica suigrača: njegov šesterokut preko tvojeg + međusobni omjer u dvobojima. */
export default async function Igrac({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const { id } = await params;
  if (id === profile.id) return notFound();
  const admin = createAdminClient();
  const { data: p } = await admin.from('profiles').select('id,display_name,team_id,xp,duel_rating,duel_games').eq('id', id).maybeSingle();
  if (!p || (p.team_id !== profile.team_id && profile.role !== 'admin')) notFound();
  const [his, mine, { data: duels }] = await Promise.all([
    playerHex(p.id),
    playerHex(profile.id),
    admin.from('duels').select('winner').eq('status', 'done').or(`and(challenger.eq.${profile.id},opponent.eq.${p.id}),and(challenger.eq.${p.id},opponent.eq.${profile.id})`),
  ]);
  const w = (duels ?? []).filter((d) => d.winner === profile.id).length;
  const l = (duels ?? []).filter((d) => d.winner === p.id).length;
  const dr = (duels ?? []).length - w - l;
  const better = his.axes.filter((a, i) => a.value != null && mine.axes[i].value != null && a.value > mine.axes[i].value!).map((a) => a.label);
  const worse = his.axes.filter((a, i) => a.value != null && mine.axes[i].value != null && a.value < mine.axes[i].value!).map((a) => a.label);

  return (
    <div className="stagger flex flex-col gap-5">
      <Link href="/ekipa" className="w-fit text-[14px] text-muted hover:text-text">← Ekipa</Link>
      <PlayerCard
        name={p.display_name}
        xp={p.xp ?? 0}
        rating={p.duel_rating ?? 1000}
        games={p.duel_games ?? 0}
        hex={his}
        compare={{ name: 'Ti', hex: mine, rating: profile.duel_rating ?? 1000 }}
      />
      {(better.length > 0 || worse.length > 0) && (
        <section className="card flex flex-col gap-1.5 text-[14px]">
          {better.length > 0 && <p><span className="text-muted">{p.display_name} je jači:</span> <strong>{better.join(', ')}</strong></p>}
          {worse.length > 0 && <p><span className="text-muted">Ti si jači:</span> <strong>{worse.join(', ')}</strong></p>}
        </section>
      )}
      <section className="card flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Međusobno</span>
          <span className="h-display text-[26px] tabular-nums"><span className="text-ok">{w}</span><span className="text-muted"> : </span><span className="text-red-text">{l}</span>{dr ? <span className="text-[14px] text-muted"> · {dr} nerij.</span> : null}</span>
        </div>
        <Link href="/igre" className="btn-primary btn-sm">⚔️ Izazovi</Link>
      </section>
    </div>
  );
}
