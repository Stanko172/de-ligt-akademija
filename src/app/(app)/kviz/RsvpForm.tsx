'use client';

import { useState, useTransition } from 'react';
import { setRsvp } from './actions';

type Status = 'dolazim' | 'mozda' | 'ne';
const OPTIONS: { v: Status; label: string }[] = [
  { v: 'dolazim', label: 'Dolazim' },
  { v: 'mozda', label: 'Možda' },
  { v: 'ne', label: 'Ne mogu' },
];

export function RsvpForm({ quizId, current, currentReason }: { quizId: number; current?: Status; currentReason?: string | null }) {
  const [status, setStatus] = useState<Status | undefined>(current);
  const [reason, setReason] = useState(currentReason ?? '');
  const [saved, setSaved] = useState(!!current);
  const [pending, start] = useTransition();

  function save(s: Status, r = reason) {
    setStatus(s);
    start(async () => {
      await setRsvp(quizId, s, r);
      setSaved(true);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Dolaziš li?">
        {OPTIONS.map((o) => (
          <button key={o.v} type="button" role="radio" aria-checked={status === o.v} disabled={pending}
            onClick={() => { setSaved(false); if (o.v === 'dolazim') save(o.v, ''); else setStatus(o.v); }}
            className={`${status === o.v ? 'btn-primary' : 'btn-ghost'} px-2 text-[15px]`}>
            {o.label}
          </button>
        ))}
      </div>
      {status && status !== 'dolazim' && (
        <form onSubmit={(e) => { e.preventDefault(); save(status); }} className="flex flex-col gap-2.5">
          <label className="label" htmlFor="reason">Zašto? (vidi cijela ekipa, ne moraš)</label>
          <input id="reason" value={reason} onChange={(e) => { setReason(e.target.value); setSaved(false); }} placeholder="npr. radim do 21h" className="field bg-surface" />
          <button disabled={pending} className="btn-ghost btn-sm self-start">{pending ? 'Spremam…' : 'Spremi'}</button>
        </form>
      )}
      {saved && !pending && <p className="text-[14px] text-muted">Spremljeno. Možeš promijeniti kad god želiš.</p>}
    </div>
  );
}
