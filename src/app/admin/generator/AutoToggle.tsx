'use client';

import { useState, useTransition } from 'react';
import { toggleAutoGenerate } from './actions';

/** Prekidač: automatsko tjedno punjenje pitanjima (ponedjeljkom u 5:00) uključeno ili isključeno. */
export function AutoToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={pending}
      onClick={() => start(async () => setOn(await toggleAutoGenerate(!on)))}
      className="card flex w-full items-center justify-between gap-4 text-left transition-colors hover:bg-surface-2/60 disabled:opacity-70"
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-semibold">Automatsko punjenje {on ? 'uključeno' : 'isključeno'}</span>
        <span className="text-[13px] text-muted">
          {on ? 'Svakog ponedjeljka u 5:00 generator sam doda oko 50 novih pitanja.' : 'Generator se ne pokreće sam. Ručno pokretanje i dalje radi.'}
        </span>
      </span>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-ok' : 'bg-line-strong'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-6' : 'left-1'}`} />
      </span>
    </button>
  );
}
