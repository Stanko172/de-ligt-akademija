'use client';

import { useActionState } from 'react';
import type { SignupState } from './actions';

export function SignupForm({ action, withTeam = false, submitLabel }: { action: (s: SignupState, f: FormData) => Promise<SignupState>; withTeam?: boolean; submitLabel: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {withTeam && (
        <label className="flex flex-col gap-2 text-[14px] text-muted">
          Ime ekipe
          <input name="team" required maxLength={40} placeholder="npr. Ctrl Alt De Ligt" className="field min-h-[54px] bg-surface" />
        </label>
      )}
      <label className="flex flex-col gap-2 text-[14px] text-muted">
        Tvoje ime
        <input name="name" required maxLength={40} autoComplete="given-name" placeholder="Kako te ekipa zove" className="field min-h-[54px] bg-surface" />
      </label>
      <label className="flex flex-col gap-2 text-[14px] text-muted">
        Korisničko ime
        <input name="username" required autoComplete="username" autoCapitalize="none" placeholder="bez razmaka, npr. ivan" className="field min-h-[54px] bg-surface" />
      </label>
      <label className="flex flex-col gap-2 text-[14px] text-muted">
        Lozinka
        <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="barem 8 znakova" className="field min-h-[54px] bg-surface" />
      </label>
      {state?.error && <p role="alert" className="text-[15px] text-red-text">{state.error}</p>}
      <button disabled={pending} className="btn-primary mt-2 w-full">{pending ? 'Samo trenutak…' : submitLabel}</button>
    </form>
  );
}
