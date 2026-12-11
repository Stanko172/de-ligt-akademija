'use client';

import { useState } from 'react';
import { calibrateStep } from './igre/actions';

/**
 * Sadržaj bez procjene težine (nova pitanja i zapisi igara): admin sam pokreće AI procjenu gumbom.
 * Radi u serijama dok ne ostane ništa; poslije težinu ispravljaju odgovori igrača.
 * Dok procjena ne prođe, igre koriste težinu iz oznake 1–5.
 */
export function AutoCalibrate({ pending }: { pending: number }) {
  const [left, setLeft] = useState(pending);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  async function run() {
    setRunning(true);
    setError('');
    for (let i = 0; i < 80; i++) {
      const r = await calibrateStep();
      const rest = r.left.questions + r.left.items;
      setLeft(rest);
      if (r.error) { setError(r.error); break; }
      if (!r.done || !rest) break;
    }
    setRunning(false);
  }

  if (!left && !running && !error) return null;
  return (
    <div role="status" className="fixed bottom-4 right-4 z-50 flex max-w-xs items-center gap-2.5 rounded-[12px] border border-line bg-surface px-3.5 py-2.5 text-[13px] text-text-soft shadow-lg">
      {running && <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-text-soft" aria-hidden />}
      <span className="flex-1">
        {error ? `Procjena težine nije uspjela (${error}).` : running ? `AI procjenjuje težinu… još ${left}` : `${left} bez procjene težine`}
      </span>
      {!running && (
        <button type="button" onClick={run} className="btn-primary btn-sm shrink-0">
          {error ? 'Pokušaj opet' : 'Procijeni'}
        </button>
      )}
    </div>
  );
}
