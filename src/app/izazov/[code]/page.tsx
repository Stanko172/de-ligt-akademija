import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { getMe } from '@/lib/auth';
import { duelByCode, duelPlays } from '@/lib/duels';
import { createAdminClient } from '@/lib/supabase/admin';
import { acceptByCode } from '@/app/(app)/igre/actions';
import { signupForChallenge } from '@/app/nova-ekipa/actions';
import { SignupForm } from '@/app/nova-ekipa/SignupForm';

export const dynamic = 'force-dynamic';

async function load(code: string) {
  const d = await duelByCode(code);
  if (!d) return null;
  const [{ data: who }, plays] = await Promise.all([
    createAdminClient().from('profiles').select('display_name').eq('id', d.challenger).single(),
    duelPlays(d.id),
  ]);
  const ch = plays.find((p) => p.user_id === d.challenger);
  return { d, name: who?.display_name ?? 'Netko', score: ch?.finished_at ? ch.score : null };
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const x = await load((await params).code);
  if (!x) return { title: 'De Ligt Akademija' };
  const game = x.d.kind === 'penali' ? 'Penali' : '60 sekundi';
  const { siteUrl } = await import('@/lib/teams');
  return {
    openGraph: { images: [`${siteUrl()}/api/slika/izazov?c=${x.d.code}`] },
    title: `${x.name} te izaziva: ${game}`,
    description: x.score != null ? `${x.name} ima ${x.score}${x.d.kind === 'penali' ? '/5' : ' točnih'}. Možeš li bolje?` : 'Nogometni kviz dvoboj u De Ligt Akademiji.',
  };
}

export default async function Izazov({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [x, me] = await Promise.all([load(code), getMe()]);
  const game = x?.d.kind === 'penali' ? 'Penali' : '60 sekundi';
  const taken = !!x?.d.opponent && x.d.opponent !== me?.user.id && x.d.challenger !== me?.user.id;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col gap-8 px-6 pb-10 pt-12">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo width={140} />
        {x ? (
          <>
            <span className="eyebrow">{x.d.kind === 'penali' ? '⚽' : '⏱'} {game}</span>
            <h1 className="h-display text-[30px] leading-tight">{x.name} te izaziva!</h1>
            <p className="text-[16px] leading-relaxed text-text-soft">
              {x.d.kind === 'penali' ? 'Svatko puca 5 nogometnih pitanja – točan odgovor je gol.' : 'Isti zadatak, 60 sekundi – tko nabroji više točnih.'}
              {x.score != null && <> {x.name} ima <strong className="text-text">{x.score}{x.d.kind === 'penali' ? '/5' : ' točnih'}</strong>. Možeš li bolje?</>}
            </p>
          </>
        ) : (
          <h1 className="h-display text-[26px]">Ovaj izazov više ne postoji</h1>
        )}
      </div>

      {x && (taken ? (
        <p className="text-center text-[15px] text-text-soft">Ovaj izazov je već prihvatio netko drugi. <Link href="/nova-ekipa" className="font-semibold">Napravi svoju ekipu</Link> i izazovi prijatelje.</p>
      ) : me ? (
        <form action={acceptByCode.bind(null, code)}><button className="btn-primary w-full">{x.d.challenger === me.user.id ? 'Otvori svoj izazov' : 'Prihvati i igraj'}</button></form>
      ) : (
        <>
          <SignupForm action={signupForChallenge.bind(null, code)} submitLabel="Napravi račun i igraj" />
          <p className="text-center text-[14px] text-muted">Već imaš račun? <Link href={`/prijava?next=/izazov/${code}`} className="font-semibold">Prijavi se</Link></p>
        </>
      ))}
    </main>
  );
}
