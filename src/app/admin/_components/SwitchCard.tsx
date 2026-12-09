'use client';

import { useState, useTransition } from 'react';

/** Prekidač za automatski posao (npr. onaj koji troši AI tokene): naslov, opis za uključeno/isključeno. */
export function SwitchCard({ initial, title, onText, offText, action }: { initial: boolean; title: string; onText: string; offText: string; action: (on: boolean) => Promise<boolean> }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={pending}
      onClick={() => start(async () => setOn(await action(!on)))}
      className="card flex w-full items-center justify-between gap-4 text-left transition-colors hover:bg-surface-2/60 disabled:opacity-70"
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">{title} {on ? 'uključena' : 'isključena'}</span>
        <span className="text-[13px] text-muted">{on ? onText : offText}</span>
      </span>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-ok' : 'bg-line-strong'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}
