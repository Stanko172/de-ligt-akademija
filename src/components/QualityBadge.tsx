type Q = { verdict: string; note: string } | null | undefined;

const UI: Record<string, { label: string; cls: string }> = {
  ok: { label: 'AI: taman', cls: 'border-ok/40 text-ok' },
  prelagano: { label: 'AI: prelagano', cls: 'border-warn/40 text-warn' },
  pretesko: { label: 'AI: preteško', cls: 'border-warn/40 text-warn' },
  suho: { label: 'AI: suho', cls: 'border-warn/40 text-warn' },
  sumnjivo: { label: 'AI: provjeri točnost', cls: 'border-red/50 text-red-text' },
};

/** Oznaka AI provjere kvalitete; uz "withNote" prikazuje i obrazloženje. */
export function QualityBadge({ quality, withNote }: { quality: Q; withNote?: boolean }) {
  if (!quality) return null;
  const ui = UI[quality.verdict] ?? UI.ok;
  return (
    <span className="inline-flex flex-col gap-1">
      <span className={`inline-flex w-fit items-center rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${ui.cls}`}>{ui.label}</span>
      {withNote && quality.note && <span title={quality.note} className="line-clamp-2 text-[13px] leading-relaxed text-muted">{quality.note}</span>}
    </span>
  );
}
