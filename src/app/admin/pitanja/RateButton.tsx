'use client';

import { useState } from 'react';
import { rateUnrated } from '../actions';

/** Pokreće AI provjeru za neocijenjena pitanja, 20 po 20, dok ne prođe sve. */
export function RateButton({ unrated }: { unrated: number }) {
  const [left, setLeft] = useState(unrated);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function run() {
    setBusy(true);
    setError(false);
    try {
      let remaining = left;
      while (remaining > 0) {
        const r = await rateUnrated();
        if (r.rated === 0) break;
        remaining = r.left;
        setLeft(remaining);
      }
    } catch {
      setError(true);
    }
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-3">
      {error && <span className="text-[13px] text-warn">Prekinuto, probaj ponovno.</span>}
      <button type="button" onClick={run} disabled={busy || left === 0} className="btn-ghost btn-sm">
        {busy ? `AI provjerava… još ${left}` : left === 0 ? 'Sve ocijenjeno' : `AI provjera (${left} neocijenjenih)`}
      </button>
    </div>
  );
}
