'use client';

import { useActionState, useState, useTransition } from 'react';
import { createMember, resetPassword } from '../actions';

export function AddMember() {
  const [state, action, pending] = useActionState(createMember, undefined);
  return (
    <form action={action} className="card grid gap-4 md:grid-cols-3">
      <label className="flex flex-col gap-2"><span className="label">Ime</span><input name="name" required placeholder="Matija" className="field" /></label>
      <label className="flex flex-col gap-2"><span className="label">Korisničko ime</span><input name="username" required placeholder="matija" autoCapitalize="none" className="field" /></label>
      <label className="flex flex-col gap-2"><span className="label">Privremena lozinka</span><input name="password" placeholder="prazno = složi sam" className="field" /></label>
      <div className="flex flex-wrap items-center gap-4 md:col-span-3">
        <button disabled={pending} className="btn-primary">{pending ? 'Dodajem…' : 'Dodaj člana'}</button>
        {state?.error && <span role="alert" className="text-[14px] text-red-text">{state.error}</span>}
        {state?.ok && <span className="text-[14px] text-ok">{state.ok}</span>}
      </div>
      <p className="text-[13px] text-muted md:col-span-3">Član pri prvoj prijavi mora postaviti svoju lozinku. Privremenu mu pošalji porukom.</p>
    </form>
  );
}

export function ResetPassword({ id, name }: { id: string; name: string }) {
  const [pw, setPw] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={pending} className="btn-ghost btn-xs"
        onClick={() => { if (confirm(`Resetirati lozinku za ${name}?`)) start(async () => setPw((await resetPassword(id)).password)); }}>
        {pending ? 'Resetiram…' : 'Resetiraj lozinku'}
      </button>
      {pw && <span className="text-[14px] text-ok">Nova privremena: <strong className="select-all">{pw}</strong></span>}
    </div>
  );
}
