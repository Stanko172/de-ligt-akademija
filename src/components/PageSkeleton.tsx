/** Prikazuje se odmah nakon klika, dok server sprema stranicu. */
export function PageSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-7" aria-busy="true" aria-label="Učitavam">
      <div className="h-8 w-1/2 rounded-lg bg-surface" />
      <div className="h-40 rounded-[20px] bg-surface" />
      <div className="flex flex-col gap-3">
        <div className="h-14 rounded-xl bg-surface" />
        <div className="h-14 rounded-xl bg-surface" />
        <div className="h-14 rounded-xl bg-surface" />
      </div>
    </div>
  );
}
