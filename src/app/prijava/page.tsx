'use client';

import Link from 'next/link';
import { use, useActionState } from 'react';
import { Logo } from '@/components/Logo';
import { signIn } from './actions';

export default function Prijava({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = use(searchParams);
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col gap-8 px-6 pb-8 pt-14">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo />
        <h1 className="h-display text-[28px]">De Ligt Akademija</h1>
        <p className="text-[15px] text-muted">Prijavi se svojim računom</p>
      </div>
      <form action={action} className="flex flex-1 flex-col gap-4">
        {next && <input type="hidden" name="next" value={next} />}
        <label className="flex flex-col gap-2 text-[14px] text-muted">
          Korisničko ime
          <input name="username" autoFocus autoComplete="username" autoCapitalize="none" required className="field min-h-[54px] bg-surface" />
        </label>
        <label className="flex flex-col gap-2 text-[14px] text-muted">
          Lozinka
          <input name="password" type="password" autoComplete="current-password" required className="field min-h-[54px] bg-surface" />
        </label>
        {state?.error && <p role="alert" className="text-[15px] text-red-text">{state.error}</p>}
        <div className="flex-1" />
        <button disabled={pending} className="btn-primary w-full">{pending ? 'Prijavljujem…' : 'Prijava'}</button>
        <p className="text-center text-[14px] leading-relaxed text-muted">Zaboravio si lozinku? Javi se adminu ekipe da ti je resetira.</p>
        <Link href="/nova-ekipa" className="btn min-h-12 text-center text-[15px] font-semibold text-red-text">Nemaš ekipu? Napravi svoju</Link>
      </form>
    </main>
  );
}
