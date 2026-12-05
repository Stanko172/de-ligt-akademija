export default function Loading() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] animate-pulse flex-col gap-6 px-6 pt-4" aria-busy="true" aria-label="Slažem trening">
      <div className="h-6 w-32 rounded-lg bg-surface" />
      <div className="flex gap-1.5">{Array.from({ length: 10 }, (_, i) => <span key={i} className="h-2.5 flex-1 rounded-full bg-line-strong" />)}</div>
      <div className="h-24 rounded-2xl bg-surface" />
      <p className="text-[15px] text-muted">Slažem tvoj trening…</p>
    </div>
  );
}
