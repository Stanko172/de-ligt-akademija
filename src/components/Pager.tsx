import Link from 'next/link';

/** Paginacija za admin tablice: ?str=0,1,2… uz ostale parametre. */
export function Pager({ page, total, perPage, href }: { page: number; total: number; perPage: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Stranice" className="flex flex-wrap items-center gap-3">
      {page > 0 ? <Link href={href(page - 1)} className="btn-ghost btn-sm">← Prethodna</Link> : <span className="btn-ghost btn-sm pointer-events-none opacity-40">← Prethodna</span>}
      <span className="text-[14px] text-muted">Stranica {page + 1} od {pages}</span>
      {page + 1 < pages ? <Link href={href(page + 1)} className="btn-ghost btn-sm">Sljedeća →</Link> : <span className="btn-ghost btn-sm pointer-events-none opacity-40">Sljedeća →</span>}
    </nav>
  );
}

export function pageParam(v: string | undefined) {
  return Math.max(0, Number(v ?? 0) || 0);
}
