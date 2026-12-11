'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { BINGO_CATS } from '@/lib/bingo';
import { acceptWiki, deleteItems, recheckPlayer, setItemStatus } from '../actions';

type Row = { id: number; name: string; reason: string; title: string | null; wiki: string[] | null; wikidata: string[] | null; tags: string[] | null };
const label = (code: string) => BINGO_CATS.find((c) => c.key === `club:${code}`)?.label ?? code;
const tagLabel = (t: string) => BINGO_CATS.find((c) => c.key === t)?.label ?? t.replace('nat:', '').toUpperCase();

/** Igrači kod kojih se izvori ne slažu (ili nečega nema) – admin odluči. */
export function BingoReview({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<void>) => start(async () => { await fn(); router.refresh(); });
  if (!rows.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Na pregledu · {rows.length}</h2>
      <p className="text-[13px] text-muted">Ovi igrači još nisu u igri: izvori se ne slažu ili nečega nema. „Prihvati Wikipediju” uzima podatke s Wikipedije (prikazani ispod).</p>
      <ul className={`card flex flex-col divide-y divide-line p-0 ${pending ? 'opacity-60' : ''}`}>
        {rows.map((r) => {
          const onlyWiki = r.wiki?.filter((c) => !r.wikidata?.includes(c)) ?? [];
          const onlyWd = r.wikidata?.filter((c) => !r.wiki?.includes(c)) ?? [];
          return (
            <li key={r.id} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold">{r.name}{r.title && r.title !== r.name && <span className="text-[13px] font-normal text-muted"> · {r.title}</span>}</span>
                <span className="text-[13px] text-warn">{r.reason}</span>
              </div>
              {(onlyWiki.length > 0 || onlyWd.length > 0) && (
                <p className="text-[13px] text-text-soft">
                  {onlyWiki.length > 0 && <>Samo Wikipedija: <strong>{onlyWiki.map(label).join(', ')}</strong>. </>}
                  {onlyWd.length > 0 && <>Samo Wikidata: <strong>{onlyWd.map(label).join(', ')}</strong>.</>}
                </p>
              )}
              {r.tags && <p className="text-[12px] text-muted">Wikipedija: {r.tags.map(tagLabel).join(', ')}</p>}
              <div className="flex flex-wrap gap-2">
                {r.tags?.some((t) => t.startsWith('nat:')) && <button type="button" disabled={pending} onClick={() => run(() => acceptWiki(r.id))} className="btn-primary btn-xs">Prihvati Wikipediju</button>}
                <button type="button" disabled={pending} onClick={() => run(() => recheckPlayer(r.id))} className="btn-ghost btn-xs">Provjeri ponovno</button>
                <button type="button" disabled={pending} onClick={() => run(() => setItemStatus('bingo', [r.id], 'archived'))} className="btn-ghost btn-xs">Arhiviraj</button>
                <button type="button" disabled={pending} onClick={() => { if (confirm('Izbrisati ovog igrača? Ovo se ne može vratiti.')) run(() => deleteItems('bingo', [r.id])); }} className="btn-ghost btn-xs text-red-text">Izbriši</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
