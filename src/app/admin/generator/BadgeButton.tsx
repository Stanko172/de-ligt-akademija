'use client';

import { useState, useTransition } from 'react';
import { processPendingBadges } from './actions';

/** Gumb: obradi ručno dodane grbove koji čekaju sliku (dohvati, zacrni ime kluba); pitanje ostaje nacrt za pregled. */
export function BadgeButton({ pending: waiting }: { pending: number }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!waiting && !msg) return null;
  return (
    <div className="card flex flex-col gap-2">
      <button
        type="button"
        disabled={busy || !waiting}
        onClick={() =>
          start(async () => {
            const r = await processPendingBadges();
            setMsg(`Objavljeno: ${r.done}.${r.failed.length ? ` Nije uspjelo: ${r.failed.join('; ')}` : ''}`);
          })
        }
        className="btn btn-primary self-start disabled:opacity-60"
      >
        {busy ? 'Obrađujem grbove…' : `Obradi grbove na čekanju (${waiting})`}
      </button>
      {msg && <p className="text-[13px] text-muted">{msg}</p>}
    </div>
  );
}
