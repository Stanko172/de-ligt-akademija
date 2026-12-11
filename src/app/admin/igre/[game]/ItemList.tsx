'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { DIFF_LABEL } from '@/lib/game-content';
import { deleteItems, setItemDifficulty, setItemStatus } from '../actions';

type Item = { id: number; status: 'active' | 'draft' | 'archived'; difficulty: number; source: string; title: string; sub: string };
const STATUS = [
  { id: 'draft', label: 'Skice' },
  { id: 'active', label: 'Objavljeno' },
  { id: 'archived', label: 'Arhiva' },
] as const;
const SOURCE: Record<string, string> = { ai: 'AI', claude: 'Claude', admin: '' };
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function ItemList({ game, items, showDiff, status, diff, q, counts, base, total }: { game: string; items: Item[]; showDiff: boolean; status: Item['status']; diff: number; q: string; counts: Record<Item['status'], number>; base: string; total: number }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState(q);
  const [pending, start] = useTransition();
  const go = (o: { status?: string; tezina?: number; q?: string }) => {
    const u = new URLSearchParams();
    u.set('status', o.status ?? status);
    const d = o.tezina ?? diff;
    if (d) u.set('tezina', String(d));
    const qq = o.q ?? q;
    if (qq) u.set('q', qq);
    setSel(new Set());
    router.push(`${base}?${u.toString()}`);
  };
  // kad stignu nove skice (uvoz/AI), prebaci na njih
  const prevDrafts = useRef(counts.draft);
  useEffect(() => {
    if (counts.draft > prevDrafts.current && status !== 'draft') go({ status: 'draft' });
    prevDrafts.current = counts.draft;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts.draft]);
  useEffect(() => setSearch(q), [q]);

  const run = (fn: () => Promise<void>) => start(async () => { await fn(); setSel(new Set()); router.refresh(); });
  const ids = [...sel];
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Status" className="segmented">
          {STATUS.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={status === s.id} onClick={() => go({ status: s.id })}>
              {s.label} <span className="tabular-nums text-muted">{counts[s.id]}</span>
            </button>
          ))}
        </div>
        {showDiff && (
          <select value={diff} onChange={(e) => go({ tezina: Number(e.target.value) })} aria-label="Težina" className="field w-auto py-2 text-[14px]">
            <option value={0}>Sve težine</option>{[1, 2, 3].map((d) => <option key={d} value={d}>{DIFF_LABEL[d]}</option>)}
          </select>
        )}
        <form onSubmit={(e) => { e.preventDefault(); go({ q: search.trim() }); }} className="flex min-w-[180px] flex-1 gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Traži…" aria-label="Traži" className="field w-auto min-w-0 flex-1 py-2 text-[14px]" />
          {q && <button type="button" onClick={() => go({ q: '' })} className="btn-ghost btn-sm">Očisti</button>}
        </form>
      </div>
      <p className="text-[13px] text-muted">{total} {q || diff ? 'pronađeno' : 'ukupno'}</p>

      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[14px]">
          <label className="flex items-center gap-2 text-muted">
            <input type="checkbox" checked={sel.size > 0 && items.every((i) => sel.has(i.id))} onChange={(e) => setSel(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())} className="h-4 w-4 accent-[var(--color-red)]" />
            {sel.size ? `Odabrano ${sel.size}` : 'Odaberi sve na stranici'}
          </label>
          {sel.size > 0 && (
            <>
              {status !== 'active' && <button type="button" disabled={pending} onClick={() => run(() => setItemStatus(game, ids, 'active'))} className="btn-primary btn-xs">{status === 'archived' ? 'Vrati' : 'Objavi'}</button>}
              {status !== 'archived' && <button type="button" disabled={pending} onClick={() => run(() => setItemStatus(game, ids, 'archived'))} className="btn-ghost btn-xs">Arhiviraj</button>}
              <button type="button" disabled={pending} onClick={() => { if (confirm(`Izbrisati ${ids.length} zapisa? Ovo se ne može vratiti.`)) run(() => deleteItems(game, ids)); }} className="btn-ghost btn-xs text-red-text">Izbriši</button>
            </>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <p className="rounded-[18px] border border-dashed border-line-strong px-6 py-10 text-center text-[15px] text-muted">{status === 'draft' ? 'Nema skica. Dodaj sadržaj gore.' : 'Ništa ovdje.'}</p>
      ) : (
        <ul className={`card flex flex-col divide-y divide-line p-0 transition-opacity ${pending ? 'opacity-60' : ''}`}>
          {items.map((i) => (
            <li key={i.id} className={`flex items-start gap-3 px-4 py-3 ${sel.has(i.id) ? 'bg-red/5' : ''}`}>
              <input type="checkbox" checked={sel.has(i.id)} onChange={() => toggle(i.id)} aria-label="Odaberi" className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-red)]" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-semibold leading-snug">{i.title}</span>
                {i.sub && <span className="text-[13px] leading-snug text-muted">{i.sub}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {SOURCE[i.source] && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted">{SOURCE[i.source]}</span>}
                {showDiff && (
                  <select value={i.difficulty} disabled={pending} onChange={(e) => run(() => setItemDifficulty(game, i.id, Number(e.target.value)))} aria-label="Težina" className="rounded-[8px] border border-line bg-bg px-1.5 py-1 text-[12px]">
                    {[1, 2, 3].map((d) => <option key={d} value={d}>{DIFF_LABEL[d]}</option>)}
                  </select>
                )}
                {i.status !== 'active' && <button type="button" disabled={pending} onClick={() => run(() => setItemStatus(game, [i.id], 'active'))} className="btn-primary btn-xs">{i.status === 'archived' ? 'Vrati' : 'Objavi'}</button>}
                {i.status !== 'archived' && <button type="button" disabled={pending} onClick={() => run(() => setItemStatus(game, [i.id], 'archived'))} className="btn-ghost btn-xs">Arhiviraj</button>}
                <button type="button" disabled={pending} onClick={() => { if (confirm('Izbrisati ovaj zapis? Ovo se ne može vratiti.')) run(() => deleteItems(game, [i.id])); }} className="btn-ghost btn-xs text-red-text">Izbriši</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
