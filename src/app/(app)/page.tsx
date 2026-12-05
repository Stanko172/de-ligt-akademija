import Link from 'next/link';
import { Chevron } from '@/components/Chevron';
import { StreakBadge } from '@/components/StreakBadge';
import { requireMember } from '@/lib/auth';
import { attemptsToday, DAILY_SIZE, daysUntil, formatQuizDate, myStreak, nextQuiz, weekRecap } from '@/lib/data';

export const dynamic = 'force-dynamic';

export default async function Pocetna() {
  const { supabase, profile } = await requireMember();
  const [done, days, quiz, week] = await Promise.all([
    attemptsToday(supabase, profile.id),
    myStreak(supabase, profile.id),
    nextQuiz(supabase),
    weekRecap(supabase, profile.id),
  ]);
  const left = Math.max(0, DAILY_SIZE - done);
  const today = new Date().toLocaleDateString('hr-HR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Sarajevo' });
  const myRsvp = quiz?.rsvps.find((r) => r.user_id === profile.id);
  const coming = quiz?.rsvps.filter((r) => r.status === 'dolazim').length ?? 0;

  return (
    <div className="stagger flex flex-col gap-7">
      <header className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-[14px] capitalize text-muted">{today}</span>
          <h1 className="h-display text-[28px]">Bok, {profile.display_name}</h1>
        </div>
        <Link href="/profil" aria-label="Moj profil" className="h-display flex h-11 w-11 items-center justify-center rounded-full bg-surface text-red-text md:hidden">
          {profile.display_name.charAt(0)}
        </Link>
      </header>

      <section className="card flex flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">Današnji trening</span>
            <h2 className="h-display text-[26px] leading-tight">{left > 0 ? `${left} pitanja · ${Math.ceil(left / 2)} min` : 'Gotovo za danas'}</h2>
          </div>
          <StreakBadge days={days} />
        </div>
        {left > 0 ? (
          <Link href="/vjezba" className="btn-primary">Kreni</Link>
        ) : (
          <Link href="/vjezba?mod=jos" className="btn-ghost">Još 10 pitanja</Link>
        )}
      </section>

      {quiz && !myRsvp && (
        <section aria-label="Danas za tebe" className="flex flex-col">
          <Link href="/kviz" className="row-link">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-red" />
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-semibold">Dolaziš na kviz {formatQuizDate(quiz.starts_at).day.toLowerCase()}?</span>
              <span className="text-[13px] text-muted">{coming > 0 ? `${coming} već dolazi` : 'Javi ekipi'}</span>
            </span>
            <Chevron />
          </Link>
        </section>
      )}

      {week.answered > 0 && (
        <section aria-label="Ovaj tjedan" className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border border-line px-2 py-3"><div className="h-display text-[24px]">{week.answered}</div><div className="text-[12px] text-muted">odgovora ovaj tjedan</div></div>
          <div className="rounded-2xl border border-line px-2 py-3"><div className="h-display text-[24px] text-ok">{week.correct}</div><div className="text-[12px] text-muted">točnih</div></div>
          <div className="rounded-2xl border border-line px-2 py-3"><div className="h-display text-[24px] text-red-text">{week.learnedTotal + week.onTheWay}</div><div className="text-[12px] text-muted">{week.learnedTotal > 0 ? `${week.learnedTotal} naučeno` : 'na putu do naučenog'}</div></div>
        </section>
      )}

      {quiz && (
        <Link href="/kviz" className="card-link flex items-center justify-between gap-3 rounded-[20px] border border-line px-5 py-4 text-text">
          <span className="flex flex-col gap-1">
            <span className="text-[13px] text-muted">
              Sljedeći kviz · {(() => { const d = daysUntil(quiz.starts_at); return d <= 0 ? 'danas' : d === 1 ? 'sutra' : `za ${d} dana`; })()}
            </span>
            <span className="h-display text-[19px]">{formatQuizDate(quiz.starts_at).day} · {quiz.venue}</span>
            <span className="text-[14px] font-semibold text-red-text">
              {myRsvp ? (myRsvp.status === 'dolazim' ? 'Dolaziš' : myRsvp.status === 'mozda' ? 'Možda dolaziš' : 'Ne možeš doći') : 'Potvrdi dolazak'}
            </span>
          </span>
          <Chevron size={20} />
        </Link>
      )}
    </div>
  );
}
