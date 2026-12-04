'use client';

import { useActionState } from 'react';
import { createQuiz } from '../actions';

export function QuizForm({ defaultVenue }: { defaultVenue?: string }) {
  const [state, action, pending] = useActionState(createQuiz, undefined);
  return (
    <form action={action} className="card grid gap-4 md:grid-cols-2">
      <label className="flex flex-col gap-2"><span className="label">Datum</span><input type="date" name="date" required className="field" /></label>
      <label className="flex flex-col gap-2"><span className="label">Vrijeme</span><input type="time" name="time" defaultValue="20:00" required className="field" /></label>
      <label className="flex flex-col gap-2 md:col-span-2"><span className="label">Lokal</span><input name="venue" defaultValue={defaultVenue} required placeholder="npr. Caffe bar Centar, Ljubuški" className="field" /></label>
      <label className="flex flex-col gap-2 md:col-span-2"><span className="label">Napomena (ne mora)</span><input name="note" placeholder="npr. tema večeri: Premier liga" className="field" /></label>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <button disabled={pending} className="btn-primary">{pending ? 'Spremam…' : 'Zakaži kviz'}</button>
        {state?.error && <span role="alert" className="text-[14px] text-red-text">{state.error}</span>}
        {state?.ok && <span className="text-[14px] text-ok">{state.ok}</span>}
      </div>
    </form>
  );
}
