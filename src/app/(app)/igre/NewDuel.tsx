'use client';

import { useActionState } from 'react';
import { newDuel } from './actions';

export function NewDuel({ kind, members, disabled }: { kind: 'penali' | 'sezdeset'; members: { id: string; display_name: string }[]; disabled?: string }) {
  const [state, action, pending] = useActionState(newDuel, undefined);
  return (
    <form action={action} className="flex flex-col gap-2.5">
      <input type="hidden" name="kind" value={kind} />
      <label className="sr-only" htmlFor={`opp-${kind}`}>Protivnik</label>
      <select id={`opp-${kind}`} name="opponent" defaultValue="link" className="field min-h-12 bg-bg">
        <option value="link">Bilo tko – pošalji link</option>
        {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
      </select>
      <button disabled={pending || !!disabled} className="btn-primary">{pending ? 'Slažem…' : 'Izazovi i igraj prvi'}</button>
      {(state?.error || disabled) && <p role="alert" className="text-[13px] text-warn">{state?.error ?? disabled}</p>}
    </form>
  );
}
