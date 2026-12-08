import { Avatar } from '@/components/ui';
import { LevelChip } from '@/components/LevelCard';
import { Hexagon, HexLegend } from '@/components/Hexagon';
import type { HexValue } from '@/lib/hexagon';
import { ratingTier } from '@/lib/rating';

/** Kartica igrača: ukupna ocjena (OVR), razina, rejting dvoboja i šesterokut. */
export function PlayerCard({ name, xp, rating, games, hex, compare }: {
  name: string; xp: number; rating: number; games: number;
  hex: { axes: HexValue[]; ovr: number | null };
  compare?: { name: string; hex: { axes: HexValue[]; ovr: number | null }; rating: number };
}) {
  const tier = ratingTier(rating);
  return (
    <section className="relative overflow-hidden rounded-[24px] border border-line bg-[radial-gradient(120%_80%_at_0%_0%,rgba(208,47,60,0.22),rgba(31,31,35,1)_55%)] p-5">
      <div className="flex items-center gap-4">
        <div className="flex h-[74px] w-[64px] shrink-0 flex-col items-center justify-center rounded-[16px] bg-bg/60" aria-label={hex.ovr != null ? `Ukupna ocjena ${hex.ovr}` : 'Ukupna ocjena još nije poznata'}>
          <span className="h-display text-[30px] leading-none tabular-nums">{hex.ovr ?? '?'}</span>
          <span className="text-[10px] font-bold tracking-[0.12em] text-muted">OVR</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-center gap-2"><Avatar name={name} size={26} /><span className="truncate text-[17px] font-semibold">{name}</span></span>
          <span className="flex flex-wrap items-center gap-1.5">
            <LevelChip xp={xp} />
            <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[12px] font-semibold text-text-soft" title="Rejting dvoboja">⚔️ {rating}{games > 0 ? ` · ${tier.icon} ${tier.name}` : ''}</span>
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
