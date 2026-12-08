import { levelOf, LEVELS, starsLabel } from '@/lib/xp';

/** Razina igrača: ikona, ime, XP i traka do sljedeće razine. */
export function LevelCard({ xp, week }: { xp: number; week?: number }) {
  const l = levelOf(xp);
  return (
    <section className="card flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] bg-surface-2 text-[30px]">{l.icon}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Razina {l.index + 1} od {LEVELS.length}</span>
          <span className="h-display text-[22px] leading-tight">{l.name}{l.stars > 0 && <span className="ml-1.5 text-[#f2c14e]">{starsLabel(l.stars)}</span>}</span>
        </div>
        <span className="flex flex-col items-end">
          <span className="h-display text-[22px] tabular-nums">{xp}</span>
          <span className="text-[11px] text-muted">XP</span>
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="block h-2.5 overflow-hidden rounded-full bg-line" aria-hidden>
          <span className="block h-full origin-left animate-fill rounded-full bg-gradient-to-r from-red to-[#f2c14e]" style={{ width: `${Math.max(3, l.progress * 100)}%` }} />
        </span>
        <span className="flex justify-between text-[12px] text-muted">
          <span>{l.next ? `Još ${l.toNext} XP do: ${l.next.icon} ${l.next.name}` : `Još ${l.toNext} XP do sljedeće ★`}</span>
          {week != null && week > 0 && <span className="text-ok">+{week} ovaj tjedan</span>}
        </span>
      </div>
    </section>
  );
}

export function LevelChip({ xp }: { xp: number }) {
  const l = levelOf(xp);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[12px] font-semibold text-text-soft" title={`${xp} XP`}>
      <span aria-hidden>{l.icon}</span>{l.name}{l.stars > 0 && <span className="text-[#f2c14e]">{starsLabel(l.stars)}</span>}
    </span>
  );
}
