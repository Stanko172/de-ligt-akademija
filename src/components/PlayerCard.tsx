import { Hexagon, HexLegend } from '@/components/Hexagon';
import type { HexValue } from '@/lib/hexagon';
import { ratingTier } from '@/lib/rating';
import { levelOf, starsLabel } from '@/lib/xp';

/** Kartica igrača: ukupna ocjena (OVR), razina, rejting dvoboja i šesterokut. */
export function PlayerCard({ name, xp, rating, games, hex, compare }: {
  name: string; xp: number; rating: number; games: number;
  hex: { axes: HexValue[]; ovr: number | null };
  compare?: { name: string; hex: { axes: HexValue[]; ovr: number | null }; rating: number };
}) {
  const tier = ratingTier(rating);
  const lvl = levelOf(xp);
  return (
    <section className="relative overflow-hidden rounded-[24px] border border-line bg-[radial-gradient(120%_80%_at_0%_0%,rgba(208,47,60,0.22),rgba(31,31,35,1)_55%)] p-5">
      <div className="flex items-center gap-4">
        <div className="flex h-[74px] w-[64px] shrink-0 flex-col items-center justify-center rounded-[16px] bg-bg/60" aria-label={hex.ovr != null ? `Ukupna ocjena ${hex.ovr}` : 'Ukupna ocjena još nije poznata'}>
          <span className="h-display text-[30px] leading-none tabular-nums">{hex.ovr ?? '?'}</span>
          <span className="text-[10px] font-bold tracking-[0.12em] text-muted">OVR</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-[18px] font-semibold leading-tight">{name}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-text-soft">
            <span className="whitespace-nowrap">{lvl.icon} {lvl.name}{lvl.stars > 0 ? ` ${starsLabel(lvl.stars)}` : ''}</span>
            <span aria-hidden className="text-muted">·</span>
            <span className="whitespace-nowrap" title="Rejting dvoboja">⚔️ {games > 0 ? rating : '—'}{games > 0 ? <span className="text-muted"> {tier.name}</span> : null}</span>
          </span>
        </div>
        {compare && (
          <div className="flex h-[74px] w-[64px] shrink-0 flex-col items-center justify-center rounded-[16px] border border-[#f2c14e]/40 bg-bg/60">
            <span className="h-display text-[30px] leading-none tabular-nums text-[#f2c14e]">{compare.hex.ovr ?? '?'}</span>
            <span className="max-w-[60px] truncate text-[10px] font-bold text-muted">{compare.name}</span>
          </div>
        )}
      </div>
      <div className="mt-3">
        <Hexagon axes={hex.axes} compare={compare?.hex.axes} label={name} compareLabel={compare?.name} />
      </div>
      <HexLegend axes={hex.axes} />
    </section>
  );
}
