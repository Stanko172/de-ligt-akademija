'use client';

import { useEffect, useState } from 'react';
import { liveStatus } from '@/app/igraj/actions';

type S = Awaited<ReturnType<typeof liveStatus>>;

/** Traka tijekom igre uživo: protivnikov napredak (osvježava se svake 2 s). */
export function LiveBar({ duelId, opponent, total }: { duelId: number; opponent: string; total: number }) {
  const [s, setS] = useState<S>(null);
  useEffect(() => {
    let on = true;
    const tick = () => liveStatus(duelId).then((r) => on && setS(r)).catch(() => {});
    tick();
    const t = setInterval(tick, 2000);
    return () => { on = false; clearInterval(t); };
  }, [duelId]);
  if (!s) return null;
  return (
    <div className="flex items-center gap-2 rounded-full border border-red/30 bg-red/10 px-3 py-1.5 text-[13px]" aria-live="polite">
      <span aria-hidden className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red opacity-70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-red" /></span>
      <span className="font-semibold">UŽIVO</span>
      <span className="ml-auto tabular-nums">Ti <strong>{s.me.score}</strong> : <strong>{s.opp.score}</strong> {opponent}</span>
      <span className="text-muted tabular-nums">{s.opp.done ? '· gotov' : `· ${Math.min(s.opp.played, total)}/${total}`}</span>
    </div>
  );
}
