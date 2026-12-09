'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { deleteDrafts, setItemStatus } from '../igre/actions';

export type DraftRow = {
  id: number;
  game: string;
  gameLabel: string;
  icon: string;
  title: string;
  sub: string;
  source: string;
  /** Bingo: još nije provjeren iz izvora / na pregledu – ne može se objaviti */
  blocked?: string;
};

const SOURCE: Record<string, string> = { ai: 'AI', claude: 'Claude chat', admin: 'ručno' };

/** Skice svih igara: pregledaj pa objavi ili obriši (pojedinačno ili odabrane). */
export function DraftReview({ rows }: { rows: DraftRow[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [pending, start] = useTransition();
  const ready = rows.filter((r) => !r.blocked);

  const byGame = (ids: number[]) => {
    const m = new Map<string, number[]>();
    for (const r of rows) if (ids.includes(r.id)) m.set(r.game, [...(m.get(r.game) ?? []), r.id]);
    return [...m.entries()];
  };
  const run = (fn: () => Promise<unknown>) => start(async () => { await fn(); setSel(new Set()); router.refresh(); });
  const publish = (ids: number[]) => run(() => Promise.all(byGame(ids).map(([g, list]) => setItemStatus(g, list, 'active'))));
  const remove = (ids: number[]) => {
    if (!confirm(`Obrisati ${ids.length} skica? Ovo se ne može vratiti.`)) return;
    run(() => Promise.all(byGame(ids).map(([g, list]) => deleteDrafts(g, list))));
  };
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ids = [...sel];

  if (!rows.length) return <p className="card p-5 text-[14px] text-muted">Nema ničega za pregled. Novi sadržaj (iz AI-ja ili Claude chata) pojavit će se ovdje.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-[14px]">
        <label className="flex items-center gap-2 text-muted">
          <input type="checkbox" checked={sel.size > 0 && ready.every((r) => sel.has(r.id))} onChange={(e) => setSel(e.target.checked ? new Set(ready.map((r) => r.id)) : new Set())} className="h-4 w-4 accent-[var(--color-red)]" />
          {sel.size ? `Odabrano ${sel.size}` : 'Odaberi sve spremne na stranici'}
        </label>
        {sel.size > 0 && (
          <>
            <button type="button" disabled={pending} onClick={() => publish(ids)} className="btn-primary btn-xs">Objavi</button>
            <button type="button" disabled={pending} onClick={() => remove(ids)} className="btn-ghost btn-xs text-red-text">Obriši</button>
          </>
        )}
        {pending && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line-strong border-t-text-soft" aria-label="Radim…" />}
      </div>
      <ul className={`card flex flex-col divide-y divide-line p-0 ${pending ? 'opacity-60' : ''}`}>
        {rows.map((r) => (
          <li key={r.id} className="flex items-start gap-3 px-4 py-3">
            <input type="checkbox" disabled={!!r.blocked} checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Odaberi ${r.title}`} className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-red)] disabled:opacity-30" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] leading-snug">{r.title}</span>
              {r.sub && <span className="line-clamp-2 text-[13px] text-muted">{r.sub}</span>}
              <span className="text-[12px] text-muted">
                {r.icon} {r.gameLabel} · {SOURCE[r.source] ?? r.source}
                {r.blocked && <span className="text-warn"> · {r.blocked}</span>}
              </span>
            </div>
            <div className="flex shrink-0 gap-1">
              {!r.blocked && <button type="button" disabled={pending} onClick={() => publish([r.id])} className="btn-primary btn-xs">Objavi</button>}
              <button type="button" disabled={pending} onClick={() => remove([r.id])} className="btn-ghost btn-xs" aria-label={`Obriši ${r.title}`}>✕</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
