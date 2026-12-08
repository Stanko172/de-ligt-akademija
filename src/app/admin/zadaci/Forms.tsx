'use client';

import { useActionState } from 'react';
import { addTask, generateTasks, type ActionState } from '../actions';

export function AddTask() {
  const [state, action, pending] = useActionState(addTask, undefined);
  return (
    <form action={action} className="card flex flex-col gap-3">
      <label className="flex flex-col gap-2"><span className="label">Zadatak</span><input name="prompt" required placeholder="npr. Klubovi iz Londona koji su igrali u Premier ligi" className="field" /></label>
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <label className="flex flex-col gap-2"><span className="label">Primjer</span><input name="example" placeholder="npr. Fulham" className="field" /></label>
        <label className="flex flex-col gap-2"><span className="label">Težina</span><select name="difficulty" defaultValue={3} className="field">{[1, 2, 3, 4, 5].map((d) => <option key={d}>{d}</option>)}</select></label>
      </div>
      {state?.error && <p className="text-[14px] text-red-text">{state.error}</p>}
      {state?.ok && <p className="text-[14px] text-ok">{state.ok}</p>}
      <button disabled={pending} className="btn-primary btn-sm w-fit">Dodaj</button>
    </form>
  );
}

export function GenerateTasks() {
  const [state, action, pending] = useActionState<ActionState, FormData>(async () => generateTasks(), undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button disabled={pending} className="btn-ghost btn-sm">{pending ? 'AI smišlja…' : '✦ AI: predloži 10 novih'}</button>
      {state?.error && <span className="text-[14px] text-red-text">{state.error}</span>}
      {state?.ok && <span className="text-[14px] text-ok">{state.ok}</span>}
    </form>
  );
}
