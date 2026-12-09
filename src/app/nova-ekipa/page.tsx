import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { getMe } from '@/lib/auth';
import { createTeam } from './actions';
import { SignupForm } from './SignupForm';

export const metadata = { title: 'Nova ekipa · De Ligt Akademija' };

export default async function NovaEkipa() {
  if (await getMe()) redirect('/ekipa');
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col gap-8 px-6 pb-10 pt-12">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo width={150} />
        <h1 className="h-display text-[28px]">Napravi svoju ekipu</h1>
        <p className="text-[15px] leading-relaxed text-muted">Dnevni kviz, liga mjeseca s kapetanskom trakom i dueli s ekipom. Ti postaješ admin ekipe i dobivaš link za poziv.</p>
      </div>
      <SignupForm action={createTeam} withTeam submitLabel="Napravi ekipu" />
      <p className="text-center text-[14px] text-muted">Ekipa radi odmah: nakon registracije dobivaš link koji šalješ ekipi. <Link href="/prijava" className="font-semibold">Već imaš račun?</Link></p>
    </main>
  );
}
