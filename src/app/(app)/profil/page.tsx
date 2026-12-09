import Link from 'next/link';
import { signOut } from '@/app/prijava/actions';
import { Chevron } from '@/components/Chevron';
import { SubmitButton } from '@/components/SubmitButton';
import { Avatar, LevelPill, Meter, Pill, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { myStreak, myTopicStats, weekRecap } from '@/lib/data';
import { DAILY_COUNT, myDailyHistory } from '@/lib/daily-quiz';
import { bestStreak, dayStreak, monthLabel } from '@/lib/league';
import { createAdminClient } from '@/lib/supabase/admin';
import { LevelCard } from '@/components/LevelCard';
import { NotifySettings } from '@/components/NotifySettings';
import { PlayerCard } from '@/components/PlayerCard';
import { playerHex } from '@/lib/hexagon-server';
import type { NotifyPrefs } from '@/lib/notify';
import { myXpThisWeek } from '@/lib/xp-server';
import { XP, type XpSource } from '@/lib/xp';

export const dynamic = 'force-dynamic';

export default async function Profil() {
  const { supabase, profile } = await requireMember();
  const [stats, week, days, history, { data: titles }] = await Promise.all([
    myTopicStats(supabase, profile.id),
    weekRecap(supabase, profile.id),
    myStreak(supabase, profile.id),
    myDailyHistory(profile.id),
    createAdminClient().from('team_captains').select('month').eq('user_id', profile.id).order('month', { ascending: false }),
  ]);
  const [xpWeek, { data: me2 }, hex] = await Promise.all([myXpThisWeek(profile.id), createAdminClient().from('profiles').select('xp,notify').eq('id', profile.id).single(), playerHex(profile.id)]);
  const xpTotal = me2?.xp ?? 0;
  const bySource = new Map<string, number>();
  for (const e of xpWeek) bySource.set(e.source, (bySource.get(e.source) ?? 0) + e.amount);
  const weekSum = [...bySource.values()].reduce((a, b) => a + b, 0);
  const quizDays = history.map((h) => h.day);
  const best = bestStreak(quizDays);
  const now = dayStreak(quizDays);
  const perfect = history.filter((h) => h.correct >= DAILY_COUNT).length;
  const captainMonths = (titles ?? []).map((t) => t.month.slice(0, 7));
  const badges = [
    { icon: '🔥', name: '7 dana zaredom', got: best >= 7, hint: `najbolji niz ${best}` },
    { icon: '🔥', name: '30 dana zaredom', got: best >= 30, hint: `najbolji niz ${best}` },
    { icon: '💯', name: '100 dana zaredom', got: best >= 100, hint: `najbolji niz ${best}` },
    { icon: '🎯', name: 'Savršen dan', got: perfect > 0, hint: perfect > 1 ? `${perfect} puta` : 'svih 7 točno' },
    { icon: '©', name: 'Kapetan', got: captainMonths.length > 0, hint: captainMonths.length ? captainMonths.map(monthLabel).join(', ') : 'pobijedi ligu mjeseca' },
  ];
  const sorted = [...stats].sort((a, b) => b.seen - a.seen);

  return (
    <div className="stagger flex flex-col gap-8">
      <header className="flex items-center gap-4">
        <Avatar name={profile.display_name} size={60} />
        <div className="flex flex-col gap-1">
          <h1 className="h-display text-[26px] leading-tight">{profile.display_name}</h1>
          <div className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
            @{profile.username}
            {profile.role === 'admin' && <Pill tone="info">Admin</Pill>}
            {days > 1 && <Pill tone="bad">🔥 {days} dana zaredom</Pill>}
          </div>
        </div>
      </header>

      <PlayerCard name={profile.display_name} xp={xpTotal} rating={profile.duel_rating ?? 1000} games={profile.duel_games ?? 0} hex={hex} />

      <div className="flex flex-col gap-3">
        <LevelCard xp={xpTotal} week={weekSum} />
        {bySource.size > 0 && (
          <details className="group card text-[14px]">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">Odakle ti je XP ovaj tjedan <span aria-hidden className="text-muted transition-transform group-open:rotate-180">⌄</span></summary>
            <ul className="mt-3 flex flex-col gap-1.5 text-text-soft">
              {[...bySource.entries()].sort((a, b) => b[1] - a[1]).map(([src, n]) => (
                <li key={src} className="flex justify-between"><span>{XP[src as XpSource]?.label ?? src}</span><span className="tabular-nums text-ok">+{n}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-muted">XP ne ulazi u ligu – liga je samo dnevni kviz. Svaki izvor ima dnevni strop.</p>
          </details>
        )}
      </div>

      <section className="flex flex-col gap-3">
        <SectionTitle actions={<span className="text-[13px] text-muted">Dnevni kviz: {history.length} {history.length === 1 ? 'dan' : 'dana'}{now > 0 ? ` · niz ${now}` : ''}</span>}>Značke</SectionTitle>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {badges.map((b) => (
            <li key={b.name} className={`card flex flex-col items-center gap-1 p-3 text-center ${b.got ? 'border border-ok/30' : 'opacity-55'}`}>
              <span aria-hidden className={`text-[26px] ${b.got ? '' : 'grayscale'}`}>{b.icon}</span>
              <span className="text-[13px] font-semibold">{b.name}</span>
              <span className="text-[11px] text-muted">{b.got ? '✓ ' : ''}{b.hint}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* na desktopu: lijevo tjedan + postavke, desno teme (bez praznine ispod kraćeg stupca); na mobitelu redom */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:[grid-template-areas:'week_teme''settings_teme']">
        <section className="flex flex-col gap-3 lg:[grid-area:week]">
          <SectionTitle>Ovaj tjedan</SectionTitle>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none">{week.answered}</span><span className="text-[12px] text-muted">odgovora</span></div>
            <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none">{week.days}</span><span className="text-[12px] text-muted">dana treninga</span></div>
            <div className="card flex flex-col gap-0.5 p-4"><span className="h-display text-[26px] leading-none text-ok">{week.correct}</span><span className="text-[12px] text-muted">točnih</span></div>
          </div>
          <div className="card flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold">Naučeno</span>
              <span className="text-[14px] text-text-soft"><strong className="h-display text-[20px] text-text">{week.learnedTotal}</strong>{week.learnedThisWeek > 0 ? ` (+${week.learnedThisWeek})` : ''} · na putu {week.onTheWay}</span>
            </div>
            <p className="text-[13px] leading-relaxed text-muted">Pitanje je naučeno kad ga pogodiš dva puta zaredom: danas i za tjedan dana. Naučeno se više ne vraća u trening.</p>
          </div>
        </section>

        <section className="flex flex-col gap-3 lg:[grid-area:teme]">
          <SectionTitle>Teme</SectionTitle>
          <ul className="card flex flex-col p-0">
            {sorted.map((s) => (
              <li key={s.topic} className="flex flex-col gap-2 border-b border-line px-5 py-3.5 last:border-b-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold">{s.topic}</span>
                  <span className="flex items-center gap-2">
                    {s.seen >= 5 && <span className="text-[13px] text-muted">{Math.round(s.mastery * 100)} %</span>}
                    <LevelPill level={s.level} />
                  </span>
                </div>
                {s.seen > 0 && <Meter value={s.mastery} tone={s.level === 'Jak' ? 'ok' : s.level === 'Za učenje' ? 'warn' : 'neutral'} />}
                {s.seen > 0 && s.next && (
                  <span className="text-[12px] text-muted">{s.level === 'Tek počinješ' ? `Viđeno ${s.seen} pitanja` : `Još ${s.next.correctNeeded} točnih do razine ${s.next.level}`}</span>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[12px] text-muted">Postotak je koliko si temu savladao, ne koliko si pogodio.</p>
        </section>

        <div className="flex flex-col gap-8 lg:[grid-area:settings]">
      <section id="obavijesti" className="flex scroll-mt-6 flex-col gap-3">
        <SectionTitle>Obavijesti</SectionTitle>
        <NotifySettings prefs={(me2?.notify ?? {}) as NotifyPrefs} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Račun</SectionTitle>
        <div className="card flex flex-col p-0">
          {profile.role === 'admin' && (
            <Link href="/admin" className="flex min-h-[56px] items-center justify-between border-b border-line px-5 text-[15px] font-semibold text-text hover:bg-surface-2/60">Upravljanje<Chevron /></Link>
          )}
          <Link href="/dojam?od=/profil" className="flex min-h-[56px] items-center justify-between border-b border-line px-5 text-[15px] font-semibold text-text hover:bg-surface-2/60">Javi dojam<Chevron /></Link>
          <Link href="/lozinka" className="flex min-h-[56px] items-center justify-between border-b border-line px-5 text-[15px] font-semibold text-text hover:bg-surface-2/60">Promijeni lozinku<Chevron /></Link>
          <form action={signOut}>
            <SubmitButton pendingText="Odjavljujem…" className="flex min-h-[56px] w-full items-center px-5 text-left text-[15px] font-semibold text-red-text hover:bg-surface-2/60 disabled:opacity-70">Odjava</SubmitButton>
          </form>
        </div>
      </section>
        </div>
      </div>
    </div>
  );
}
