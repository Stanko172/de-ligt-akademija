'use client';

import { useActionState } from 'react';
import { changePassword } from './actions';

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="flex flex-1 flex-col gap-4">
      <label className="flex flex-col gap-2 text-[14px] text-muted">
        Nova lozinka
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className="field min-h-[54px] bg-surface" />
      </label>
      <label className="flex flex-col gap-2 text-[14px] text-muted">
        Ponovi lozinku
        <input name="again" type="password" autoComplete="new-password" minLength={8} required className="field min-h-[54px] bg-surface" />
      </label>
      <p className="text-[14px] text-muted">Barem 8 znakova.</p>
      {state?.error && <p role="alert" className="text-[15px] text-red-text">{state.error}</p>}
      <div className="flex-1" />
      <button disabled={pending} className="btn-primary w-full">{pending ? 'Spremam…' : 'Spremi lozinku'}</button>
    </form>
  );
}
