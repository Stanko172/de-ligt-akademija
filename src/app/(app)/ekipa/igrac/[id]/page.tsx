import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlayerCard } from '@/components/PlayerCard';
import { requireMember } from '@/lib/auth';
import { playerHex } from '@/lib/hexagon-server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Kartica suigrača: njegov šesterokut preko tvojeg + međusobni omjer u dvobojima. */
function LevelTag({ level }: { level: string }) {
  const tone = level === 'Jak' ? 'bg-ok/15 text-ok' : level === 'Solidno' ? 'bg-surface-2 text-text' : level === 'Za učenje' ? 'bg-warn/12 text-warn' : 'text-muted';
  return <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${tone}`}>{level === 'Tek počinješ' ? '–' : level}</span>;
}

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
      <section className="flex flex-col gap-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Teme</h2>
        <div className="card overflow-hidden p-0">
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 border-b border-line px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            <span>Tema</span><span className="w-[92px] text-center">{p.display_name.split(' ')[0]}</span><span className="w-[92px] text-center">Ti</span>
          </div>
          <ul className="divide-y divide-line">
            {his.stats.map((t) => {
              const mineT = mine.stats.find((x) => x.topic === t.topic);
              return (
                <li key={t.topic} className="grid min-h-[48px] grid-cols-[1fr_auto_auto] items-center gap-x-3 px-4 py-2">
                  <span className="text-[14px] font-semibold">{t.topic}</span>
                  <span className="flex w-[92px] justify-center"><LevelTag level={t.level} /></span>
                  <span className="flex w-[92px] justify-center">{mineT ? <LevelTag level={mineT.level} /> : null}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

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
