'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { sendFeedback } from './actions';

const FACES = [
  { v: 1, e: '😣', l: 'Loše' },
  { v: 2, e: '😕', l: 'Slabo' },
  { v: 3, e: '😐', l: 'OK' },
  { v: 4, e: '🙂', l: 'Dobro' },
  { v: 5, e: '🤩', l: 'Odlično' },
];

export function FeedbackForm({ from }: { from: string }) {
  const [state, action, pending] = useActionState(sendFeedback, undefined);
  const [rating, setRating] = useState<number | null>(null);

  if (state?.ok) {
    return (
      <div className="card flex flex-col items-center gap-3 p-8 text-center">
        <span className="text-[40px]" aria-hidden>🙌</span>
        <p className="text-[17px] font-semibold">Hvala, stiglo je!</p>
        <p className="text-[14px] text-muted">Admin čita svaki dojam.</p>
        <Link href={from || '/'} className="btn-primary mt-2">Natrag</Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="rating" value={rating ?? ''} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-[15px] font-semibold">Kako ti se sviđa aplikacija?</legend>
        <div className="grid grid-cols-5 gap-2">
          {FACES.map((f) => (
            <button key={f.v} type="button" onClick={() => setRating(rating === f.v ? null : f.v)} aria-pressed={rating === f.v}
              className={`card flex flex-col items-center gap-1 px-1 py-3 transition-colors ${rating === f.v ? 'border-red-text bg-surface-2' : 'hover:bg-surface-2/60'}`}>
              <span className="text-[26px]" aria-hidden>{f.e}</span>
              <span className="text-[12px] text-muted">{f.l}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-2">
        <span className="text-[15px] font-semibold">Što valja, što ne valja, što fali?</span>
        <textarea name="message" rows={5} maxLength={2000} className="field min-h-[120px]" placeholder="Npr. Veze su predobre, ali Bingo mi nije jasan…" />
      </label>
      {state?.error && <p className="text-[14px] text-red-text">{state.error}</p>}
      <button disabled={pending} className="btn-primary">{pending ? 'Šaljem…' : 'Pošalji dojam'}</button>
    </form>
  );
}
