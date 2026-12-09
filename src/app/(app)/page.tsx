import { playHref } from '@/lib/games';
import Link from 'next/link';
import { LevelChip } from '@/components/LevelCard';
import { StreakBadge } from '@/components/StreakBadge';
import { Avatar, LevelPill, Meter, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { attemptsToday, DAILY_SIZE, myStreak, myTopicStats, weekRecap } from '@/lib/data';
import { DAILY_COUNT, myPlay } from '@/lib/daily-quiz';
import { myDuels } from '@/lib/duels';
import { localDay, rankDay } from '@/lib/league';
import { createAdminClient } from '@/lib/supabase/admin';
import { isTestPhase } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function Pocetna() {
  const { supabase, profile } = await requireMember();
  const today = localDay();
  const [done, days, daily, duels, week, stats, teamToday, testPhase] = await Promise.all([
    attemptsToday(supabase, profile.id),
    myStreak(supabase, profile.id),
    myPlay(profile.id, today),
    myDuels(profile.id),
    weekRecap(supabase, profile.id),
    myTopicStats(supabase, profile.id),
    profile.team_id
      ? createAdminClient().from('daily_plays').select('day,user_id,score,finished_at').eq('day', today).eq('team_id', profile.team_id).not('finished_at', 'is', null)
      : Promise.resolve({ data: [] as { day: string; user_id: string; score: number; finished_at: string }[] }),
    isTestPhase(),
  ]);
  const trainLeft = Math.max(0, DAILY_SIZE - done);
  const trainDone = trainLeft === 0;
  const dailyDone = !!daily?.finished_at;
  const rank = rankDay((teamToday.data ?? []) as { day: string; user_id: string; score: number; finished_at: string }[]);
  const myRank = rank.findIndex((r) => r.user_id === profile.id);
  const turns = duels.filter((d) => d.myTurn);
  const tasks = [dailyDone, trainDone];
  const completed = tasks.filter(Boolean).length;
  const dateLabel = new Date().toLocaleDateString('hr-HR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Sarajevo' });
  // teme za vježbu: najslabije koje je već vidio, inače one koje još nije
  const focus = [...stats].sort((a, b) => (a.seen === 0 ? 1 : 0) - (b.seen === 0 ? 1 : 0) || a.mastery - b.mastery).slice(0, 3);

  const Item = ({ href, icon, title, sub, done: ok, cta, primary }: { href: string; icon: string; title: string; sub: string; done?: boolean; cta: string; primary?: boolean }) => (
    <li>
      <Link href={href} className="flex min-h-[72px] items-center gap-3.5 rounded-[16px] px-3 py-3 text-text transition-colors hover:bg-surface-2/70 active:bg-surface-2">
        <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-[20px] ${ok ? 'bg-ok/15' : primary ? 'bg-red/15' : 'bg-surface-2'}`}>{ok ? <span className="text-[18px] font-bold text-ok">✓</span> : icon}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`text-[16px] font-semibold ${ok ? 'text-text-soft' : ''}`}>{title}</span>
          <span className="truncate text-[13px] text-muted">{sub}</span>
        </span>
        <span className={`shrink-0 rounded-full px-3.5 py-2 text-[13px] font-bold ${ok ? 'bg-surface-2 text-text-soft' : primary ? 'bg-red text-white' : 'bg-surface-2 text-text'}`}>{cta}</span>
      </Link>
    </li>
  );

  return (
    <div className="stagger flex flex-col gap-7">
      {testPhase && (
        <Link href="/dojam?od=/" className="card card-link flex items-center gap-3 border border-red/30 px-4 py-3 text-text">
          <span aria-hidden className="text-[22px]">🧪</span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-semibold">Testna faza – reci što misliš</span>
            <span className="text-[13px] text-muted">Što valja, što ne valja, što fali. Treba 30 sekundi.</span>
          </span>
          <span className="shrink-0 rounded-full bg-red px-3.5 py-2 text-[13px] font-bold text-white">Javi dojam</span>
        </Link>
      )}
      <header className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-[14px] text-muted">{dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)}</span>
          <h1 className="h-display text-[28px] leading-tight md:text-[32px]">Bok, {profile.display_name}</h1>
          <Link href="/profil" className="w-fit"><LevelChip xp={(profile as { xp?: number }).xp ?? 0} /></Link>
        </div>
        <Link href="/profil" aria-label="Moj profil" className="md:hidden"><Avatar name={profile.display_name} /></Link>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-5">
          <section aria-labelledby="danas" className="card flex flex-col gap-3 p-3">
            <div className="flex items-center justify-between gap-3 px-3 pt-3">
              <div className="flex flex-col gap-1.5">
                <h2 id="danas" className="h-display text-[22px] leading-tight">{completed === tasks.length ? 'Sve za danas ✓' : 'Danas'}</h2>
                <span className="flex items-center gap-2 text-[13px] text-muted">
                  <span className="flex gap-1" aria-hidden>{tasks.map((t, i) => <span key={i} className={`h-1.5 w-8 rounded-full ${t ? 'bg-ok' : 'bg-line-strong'}`} />)}</span>
                  {completed} od {tasks.length} gotovo
                </span>
              </div>
              <StreakBadge days={days} />
            </div>
            <ul className="flex flex-col">
              <Item
                href={dailyDone ? '/kviz' : '/igraj/dnevni'}
                icon="🏆"
                title="Dnevni kviz"
                sub={dailyDone ? `${daily!.score} bodova${myRank >= 0 && rank.length > 1 ? ` · ${myRank + 1}. od ${rank.length} u ekipi` : ''}` : daily ? `Nastavi · pitanje ${Math.min(daily.current_index + 1, DAILY_COUNT)}/${DAILY_COUNT}` : `Isti za cijelu ekipu${rank.length ? ` · ${rank.length} već igralo` : ''}`}
                done={dailyDone}
                cta={dailyDone ? 'Ljestvica' : daily ? 'Nastavi' : 'Igraj'}
                primary
              />
              <Item
                href={trainDone ? '/vjezba?mod=jos' : '/vjezba'}
                icon="🎯"
                title="Trening"
                sub={trainDone ? 'Gotovo – promašeno se vraća kad dođe red' : done > 0 ? `${done} od ${DAILY_SIZE} odrađeno` : `${trainLeft} pitanja · ${Math.ceil(trainLeft / 2)} min`}
                done={trainDone}
                cta={trainDone ? 'Još 10' : done > 0 ? 'Nastavi' : 'Kreni'}
              />
              {turns.length > 0 && (
                <Item
                  href={turns.length === 1 ? playHref(turns[0].kind, turns[0].id) : '/igre'}
                  icon="⚽"
                  title={turns.length === 1 ? 'Izazov čeka tvoj potez' : `${turns.length} izazova čekaju`}
                  sub={turns.length === 1 ? (turns[0].kind === 'penali' ? 'Penali' : '60 sekundi') : 'Igre 1 na 1'}
                  cta="Igraj"
                />
              )}
            </ul>
            {!trainDone && done > 0 && <div className="px-3 pb-2"><Meter value={done / DAILY_SIZE} tone="red" /></div>}
          </section>

          {week.answered > 0 && (
            <section aria-label="Ovaj tjedan" className="flex flex-col gap-3">
              <SectionTitle>Ovaj tjedan u treningu</SectionTitle>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none">{week.answered}</span><span className="text-[12px] text-muted">odgovora</span></div>
                <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none text-ok">{week.correct}</span><span className="text-[12px] text-muted">točnih</span></div>
                <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none text-red-text">{week.learnedTotal || week.onTheWay}</span><span className="text-[12px] text-muted">{week.learnedTotal ? 'naučeno' : 'na putu'}</span></div>
              </div>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-5">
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
