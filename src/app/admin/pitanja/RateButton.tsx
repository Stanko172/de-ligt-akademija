'use client';

import { useState } from 'react';
import { rateUnrated } from '../actions';

/** Pokreće AI provjeru za neocijenjena pitanja, 20 po 20, dok ne prođe sve. */
export function RateButton({ unrated }: { unrated: number }) {
  const [left, setLeft] = useState(unrated);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      let remaining = left;
      while (remaining > 0) {
        const r = await rateUnrated();
        if (r.error) setError(r.error);
        if (r.rated === 0) break;
        remaining = r.left;
        setLeft(remaining);
      }
    } catch {
      setError('Prekinuto, probaj ponovno.');
    }
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-3">
      {error && <span role="alert" className="max-w-[360px] text-[13px] text-warn">{error}</span>}
      <button type="button" onClick={run} disabled={busy || left === 0} className="btn-ghost btn-sm">
        {busy ? `AI provjerava… još ${left}` : left === 0 ? 'Sve ocijenjeno' : `AI provjera (${left} neocijenjenih)`}
      </button>
    </div>
  );
}
