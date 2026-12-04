import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getMe } from '@/lib/auth';
import { PasswordForm } from './PasswordForm';

export default async function Lozinka() {
  const me = await getMe();
  if (!me) redirect('/prijava');
  const forced = me.profile.must_change_password;
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col gap-6 px-6 pb-8 pt-10">
      {!forced && (
        <Link href="/profil" aria-label="Natrag" className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-text">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
        </Link>
      )}
      <div className="flex flex-col gap-2">
        <h1 className="h-display text-[28px]">{forced ? `Bok, ${me.profile.display_name}` : 'Promijeni lozinku'}</h1>
        <p className="text-[15px] leading-relaxed text-muted">
          {forced ? 'Prvi put si tu. Postavi svoju lozinku umjesto privremene koju ti je dao admin.' : 'Nova lozinka vrijedi od sljedeće prijave na svim uređajima.'}
        </p>
      </div>
      <PasswordForm />
    </main>
  );
}
