'use client';

import { useEffect, useState } from 'react';
import { liveStatus } from '@/app/igraj/actions';

type S = Awaited<ReturnType<typeof liveStatus>>;

/**
 * Traka tijekom igre uživo: protivnikov napredak (osvježava se svake 2 s).
 * total = broj pitanja (penali); bez njega se prikazuje samo rezultat i stanje.
 * floating = mali plutajući natpis na vrhu (za igre koje imaju svoj raspored ekrana).
 */
export function LiveBar({ duelId, opponent, total, floating, scoreAtEnd }: { duelId: number; opponent: string; total?: number; floating?: boolean; scoreAtEnd?: boolean }) {
  const [s, setS] = useState<S>(null);
  useEffect(() => {
    let on = true;
    let t: ReturnType<typeof setTimeout>;
    const tick = () =>
      liveStatus(duelId)
        .then((r) => on && setS(r))
        .catch(() => {})
        .finally(() => { if (on) t = setTimeout(tick, 2000); });
    tick();
    return () => { on = false; clearTimeout(t); };
  }, [duelId]);
  if (!s) return null;
  const state = s.opp.done ? 'gotov' : !s.opp.started ? 'još nije krenuo' : total ? `${Math.min(s.opp.played, total)}/${total}` : 'igra';
  const score = scoreAtEnd ? (s.opp.done ? <strong>{s.opp.score}</strong> : '–') : <strong>{s.opp.score}</strong>;
  const bar = (
    <div className="flex items-center gap-2 rounded-full border border-red/30 bg-red/10 px-3 py-1.5 text-[13px] backdrop-blur" aria-live="polite">
      <span aria-hidden className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red opacity-70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-red" /></span>
      <span className="font-semibold">UŽIVO</span>
      {scoreAtEnd ? (
        <span className="ml-auto tabular-nums">{opponent} {score}</span>
      ) : (
        <span className="ml-auto tabular-nums">Ti <strong>{s.me.score}</strong> : {score} {opponent}</span>
      )}
      <span className="text-muted tabular-nums">· {state}</span>
    </div>
  );
  if (!floating) return bar;
  return <div data-live-float className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+8px)] z-50 mx-auto w-fit max-w-[92vw] bg-bg/80 rounded-full">{bar}</div>;
}
