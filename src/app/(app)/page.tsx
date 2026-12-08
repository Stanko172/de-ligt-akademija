import Link from 'next/link';
import { Chevron } from '@/components/Chevron';
import { StreakBadge } from '@/components/StreakBadge';
import { Avatar, LevelPill, Meter, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { attemptsToday, DAILY_SIZE, myStreak, myTopicStats, weekRecap } from '@/lib/data';
import { myPlay } from '@/lib/daily-quiz';
import { myDuels } from '@/lib/duels';

export const dynamic = 'force-dynamic';

export default async function Pocetna() {
  const { supabase, profile } = await requireMember();
  const [done, days, daily, duels, week, stats] = await Promise.all([
    attemptsToday(supabase, profile.id),
    myStreak(supabase, profile.id),
    myPlay(profile.id),
    myDuels(profile.id),
    weekRecap(supabase, profile.id),
    myTopicStats(supabase, profile.id),
  ]);
  const left = Math.max(0, DAILY_SIZE - done);
  const finished = left === 0;
  const today = new Date().toLocaleDateString('hr-HR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Sarajevo' });
  const dailyDone = !!daily?.finished_at;
  const turns = duels.filter((d) => d.myTurn).length;
  // teme za vježbu: najslabije koje je već vidio, inače one koje još nije
  const focus = [...stats].sort((a, b) => (a.seen === 0 ? 1 : 0) - (b.seen === 0 ? 1 : 0) || a.mastery - b.mastery).slice(0, 3);

  return (
    <div className="stagger flex flex-col gap-7">
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-[14px] capitalize text-muted">{today}</span>
          <h1 className="h-display text-[28px] leading-tight md:text-[32px]">Bok, {profile.display_name}</h1>
        </div>
        <Link href="/profil" aria-label="Moj profil" className="md:hidden"><Avatar name={profile.display_name} /></Link>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-5">
          <section className={`card relative flex flex-col gap-5 overflow-hidden p-6 ${finished ? 'border border-ok/25' : ''}`}>
            {!finished && <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-red/15 blur-3xl" />}
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1.5">
                <span className={`eyebrow ${finished ? 'text-ok' : ''}`}>{finished ? '✓ Današnji trening' : 'Današnji trening'}</span>
                <h2 className="h-display text-[26px] leading-tight">{finished ? 'Gotovo za danas' : `${left} pitanja · ${Math.ceil(left / 2)} min`}</h2>
                <p className="text-[14px] text-muted">{finished ? 'Ono što si promašio vraća se kad dođe red. Želiš li još?' : done > 0 ? `${done} od ${DAILY_SIZE} odrađeno` : 'Pitanja kojima je došao rok, slabije teme i ono najnovije.'}</p>
              </div>
              <StreakBadge days={days} />
            </div>
            {!finished && done > 0 && <Meter value={done / DAILY_SIZE} tone="red" />}
            <Link href={finished ? '/vjezba?mod=jos' : '/vjezba'} className={`relative ${finished ? 'btn-ghost' : 'btn-primary'}`}>
              {finished ? 'Još 10 pitanja' : done > 0 ? 'Nastavi' : 'Kreni'}
            </Link>
          </section>

          {!dailyDone && (
            <Link href="/kviz" className="card card-link flex items-center gap-4 border border-red/30 text-text">
              <span aria-hidden className="relative flex h-3 w-3 shrink-0"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red opacity-60" /><span className="relative inline-flex h-3 w-3 rounded-full bg-red" /></span>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-semibold">{daily ? 'Dnevni kviz te čeka – nastavi' : 'Dnevni kviz te čeka'}</span>
                <span className="text-[13px] text-muted">Isti za cijelu ekipu · bodovi za ligu mjeseca</span>
              </span>
              <Chevron />
            </Link>
          )}

          {turns > 0 && (
            <Link href="/igre" className="card card-link flex items-center gap-4 text-text">
              <span aria-hidden className="text-[22px]">⚽</span>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-semibold">{turns === 1 ? 'Jedan izazov čeka tvoj potez' : `${turns} izazova čeka tvoj potez`}</span>
                <span className="text-[13px] text-muted">Igre 1 na 1</span>
              </span>
              <Chevron />
            </Link>
          )}

          {week.answered > 0 && (
            <section aria-label="Ovaj tjedan" className="flex flex-col gap-3">
              <SectionTitle>Ovaj tjedan</SectionTitle>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none">{week.answered}</span><span className="text-[12px] text-muted">odgovora</span></div>
                <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none text-ok">{week.correct}</span><span className="text-[12px] text-muted">točnih</span></div>
                <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none text-red-text">{week.learnedTotal || week.onTheWay}</span><span className="text-[12px] text-muted">{week.learnedTotal ? 'naučeno' : 'na putu'}</span></div>
              </div>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <Link href="/kviz" className="card card-link flex flex-col gap-2 text-text">
            <span className={`eyebrow ${dailyDone ? 'text-ok' : ''}`}>{dailyDone ? '✓ Dnevni kviz' : 'Dnevni kviz'}</span>
            <span className="h-display text-[20px] leading-tight">{dailyDone ? `${daily!.score} bodova danas` : 'Još nisi igrao danas'}</span>
            <span className="mt-1 flex items-center justify-between text-[14px] font-semibold text-red-text">
              {dailyDone ? 'Ljestvica i liga' : 'Igraj'}
              <Chevron />
            </span>
          </Link>

          {focus.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle actions={<Link href="/trening" className="text-[13px] font-semibold">Sve teme →</Link>}>Vježbaj temu</SectionTitle>
              <ul className="card flex flex-col p-0">
                {focus.map((s) => (
                  <li key={s.topic} className="border-b border-line last:border-b-0">
                    <Link href={`/vjezba?tema=${encodeURIComponent(s.topic)}`} className="flex flex-col gap-2 px-5 py-3.5 text-text transition-colors hover:bg-surface-2/60">
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-[15px] font-semibold">{s.topic}</span>
                        <LevelPill level={s.level} />
                      </span>
                      {s.seen > 0 && <Meter value={s.mastery} tone={s.level === 'Jak' ? 'ok' : s.level === 'Za učenje' ? 'warn' : 'neutral'} />}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
