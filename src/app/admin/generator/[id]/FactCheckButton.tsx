'use client';

import { useState, useTransition } from 'react';
import { factCheckRunAction } from '../actions';

export function FactCheckButton({ runId }: { runId: number }) {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Awaited<ReturnType<typeof factCheckRunAction>> | null>(null);
  const [err, setErr] = useState('');
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setErr('');
            try {
              setRes(await factCheckRunAction(runId));
            } catch (e) {
              setErr(e instanceof Error ? e.message : 'Provjera nije uspjela.');
            }
          })
        }
        className="btn-ghost btn-sm"
      >
        {pending ? 'Provjeravam činjenice… (1–3 min)' : '✓ Provjeri činjenice'}
      </button>
      {err && <p className="text-[13px] text-red-text">{err}</p>}
      {res && (
        <div className="card flex flex-col gap-1.5 text-[13px]">
          <p className="font-semibold">
            Provjereno {res.checked}/{res.total}: ispravljeno {res.fixed}, maknuto {res.removed}.
          </p>
          {res.notes.map((n) => (
            <p key={n} className="text-text-soft">{n}</p>
          ))}
        </div>
      )}
    </div>
  );
}
