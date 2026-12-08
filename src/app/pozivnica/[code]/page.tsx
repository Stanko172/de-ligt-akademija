import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { getMe } from '@/lib/auth';
import { teamByCode } from '@/lib/teams';
import { joinWithInvite, switchToTeam } from '@/app/nova-ekipa/actions';
import { SignupForm } from '@/app/nova-ekipa/SignupForm';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const team = await teamByCode((await params).code);
  return { title: team ? `Pridruži se ekipi ${team.name} · De Ligt Akademija` : 'De Ligt Akademija' };
}

export default async function Pozivnica({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [team, me] = await Promise.all([teamByCode(code), getMe()]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col gap-8 px-6 pb-10 pt-12">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo width={150} />
        {team && team.status === 'active' ? (
          <>
            <span className="eyebrow">Poziv u ekipu</span>
            <h1 className="h-display text-[30px] leading-tight">{team.name}</h1>
            <p className="text-[15px] leading-relaxed text-muted">Svaki dan isti kviz za cijelu ekipu, liga mjeseca s kapetanskom trakom i dueli 1 na 1.</p>
          </>
        ) : (
          <>
            <h1 className="h-display text-[26px]">{team?.status === 'pending' ? 'Ekipa još čeka odobrenje' : 'Link ne vrijedi'}</h1>
            <p className="text-[15px] text-muted">{team?.status === 'pending' ? 'Probaj ponovno malo kasnije.' : 'Zatraži novi link od admina svoje ekipe.'}</p>
          </>
        )}
      </div>

      {team && team.status === 'active' && (
        me ? (
          me.profile.team_id === team.id ? (
            <Link href="/kviz" className="btn-primary w-full">Već si u ovoj ekipi – idi na kviz</Link>
          ) : (
            <form action={switchToTeam.bind(null, code)} className="flex flex-col gap-3">
              <p className="text-[15px] text-text-soft">Prijavljen si kao <strong>{me.profile.display_name}</strong>. Prelaskom u ovu ekipu napuštaš svoju sadašnju ekipu.</p>
              <button className="btn-primary w-full">Prijeđi u ekipu {team.name}</button>
            </form>
          )
        ) : (
          <>
            <SignupForm action={joinWithInvite.bind(null, code)} submitLabel={`Pridruži se ekipi`} />
            <p className="text-center text-[14px] text-muted">Već imaš račun? <Link href={`/prijava?next=/pozivnica/${code}`} className="font-semibold">Prijavi se</Link>, pa otvori link ponovno.</p>
          </>
        )
      )}
    </main>
  );
}
