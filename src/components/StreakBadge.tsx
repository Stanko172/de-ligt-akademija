export function StreakBadge({ days }: { days: number }) {
  if (days <= 0) return null;
  return (
    <span className="flex shrink-0 animate-glow items-center gap-2 rounded-2xl border border-red-text/30 bg-red/15 py-2 pl-2.5 pr-3">
      <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" className="origin-bottom animate-[flicker_2.8s_ease-in-out_infinite]">
        <path d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2.2 1-3.8 2.3-5 .2 1.6 1 2.6 2 3-.6-3 .2-6.2.7-9z" fill="#FF7B84" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="h-display text-[26px] text-text">{days}</span>
        <span className="mt-0.5 text-[11px] font-semibold text-red-text">{days === 1 ? 'dan zaredom' : 'dana zaredom'}</span>
      </span>
    </span>
  );
}
