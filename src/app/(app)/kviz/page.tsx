import { vezeDaily } from '@/lib/minigames';
import { startSoloGame } from '@/app/igraj/solo/actions';
import { NotifyPrompt } from '@/components/NotifyPrompt';
import Link from 'next/link';
import { Countdown } from '@/components/Countdown';
import { ShareButton } from '@/components/ShareButton';
import { Tabs } from '@/components/Tabs';
import { Avatar } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { currentCaptain, DAILY_COUNT, getOrCreateDaily, myDailyHistory, percentileToday, teamPlays, teamsThisWeek, type Answer } from '@/lib/daily-quiz';
import { BEST_DAYS, dayStreak, daysInMonth, FINALE_DAYS, isFinaleDay, localDay, monthLabel, monthStandings, rankDay } from '@/lib/league';
import { createAdminClient } from '@/lib/supabase/admin';
import { siteUrl, teamMembers } from '@/lib/teams';
import { teamQuizList } from '@/lib/team-quiz';

export const dynamic = 'force-dynamic';

const EMOJI = { correct: '🟩', partial: '🟨', wrong: '🟥' } as const;
const TILE = { correct: 'bg-ok', partial: 'bg-warn', wrong: 'bg-red' } as const;
const MEDAL = ['🥇', '🥈', '🥉'];

export default async function Kviz() {
  const { profile, team: myTeam } = await requireMember();
  const today = localDay();
  const month = today.slice(0, 7);
  const admin = createAdminClient();
  const [daily, team, members, history, captain, weekTeams, quizzes, { data: myRow }, plays, { data: startedToday }, veze] = await Promise.all([
    getOrCreateDaily(today),
    Promise.resolve(myTeam),
    teamMembers(profile.team_id),
    myDailyHistory(profile.id),
    currentCaptain(profile.team_id),
    teamsThisWeek(),
    teamQuizList(profile.team_id, profile.id),
    admin.from('daily_plays').select('*').eq('day', today).eq('user_id', profile.id).maybeSingle(),
    profile.team_id ? teamPlays(profile.team_id, `${month}-01`, today) : Promise.resolve([]),
    profile.team_id ? admin.from('daily_plays').select('user_id,finished_at').eq('day', today).eq('team_id', profile.team_id) : Promise.resolve({ data: [] as { user_id: string; finished_at: string | null }[] }),
    vezeDaily(profile.id),
  ]);
  const finished = !!myRow?.finished_at;
  const answers = (myRow?.answers ?? []) as Answer[];

  const name = new Map(members.map((m) => [m.id, m.display_name]));
  const nm = (id: string) => name.get(id) ?? '?';
  const todayRank = rankDay(plays.filter((p) => p.day === today));
  const myTodayRank = todayRank.findIndex((r) => r.user_id === profile.id);
  const star = todayRank[0]?.user_id;
  const standings = monthStandings(plays, month, today);
  const myPos = standings.findIndex((s) => s.user_id === profile.id);
  const leader = standings[0];
  const streak = dayStreak(history.map((h) => h.day), today);
  const pct = finished ? await percentileToday(myRow!.score, today) : null;
  const done = (startedToday ?? []).filter((r) => r.finished_at);
  const playedOthers = done.filter((r) => r.user_id !== profile.id).map((r) => r.user_id);
  const notYet = members.filter((m) => !done.some((r) => r.user_id === m.id));
  const rawDate = new Date().toLocaleDateString('hr-HR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Sarajevo' });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const dayNo = `${Number(today.slice(8))}.${Number(today.slice(5, 7))}.`;
  const shareText = `De Ligt Akademija · Dnevni kviz ${dayNo}\n${answers.map((a) => EMOJI[a.verdict]).join('')} · ${myRow?.score ?? 0} b${pct != null ? ` · bolji od ${pct}% igrača` : ''}`;
  const finale = isFinaleDay(today);
  const daysLeft = daysInMonth(month) - Number(today.slice(8));
  const isCap = (id: string) => captain?.user_id === id;
  const Tag = ({ id }: { id: string }) => (
    <>
      {isCap(id) && <span title="Kapetan" className="ml-1 text-[13px] text-[#f2c14e]">©</span>}
      {star === id && <span title="Pobjednik dana" className="ml-1">⭐</span>}
    </>
  );

  // ───────── Paneli ─────────
  const danas = !finished ? (
    <div className="card flex flex-col items-center gap-3 py-8 text-center">
      <span aria-hidden className="text-[34px]">🔒</span>
      <p className="text-[16px] font-semibold">Ljestvica dana je zaključana</p>
      <p className="max-w-[300px] text-[14px] leading-relaxed text-muted">
        {playedOthers.length ? `${playedOthers.length} ${playedOthers.length === 1 ? 'suigrač je već odigrao' : 'suigrača su već odigrala'}. Njihove bodove vidiš kad i ti odigraš.` : 'Nitko još nije igrao. Budi prvi i postavi ljestvicu.'}
      </p>
    </div>
  ) : (
    <ol className="card flex flex-col gap-1 p-2">
      {todayRank.map((r, i) => (
        <li key={r.user_id} className={`flex min-h-[58px] items-center gap-3 rounded-[14px] px-3 py-2 ${r.user_id === profile.id ? 'bg-red/10' : ''}`}>
          <span className="w-7 text-center text-[16px] font-bold tabular-nums text-muted">{MEDAL[i] ?? `${i + 1}.`}</span>
          <Avatar name={nm(r.user_id)} size={36} ring={isCap(r.user_id) ? 'gold' : undefined} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold">{nm(r.user_id)}<Tag id={r.user_id} /></span>
            <span className="text-[12px] text-muted">{r.correct}/{DAILY_COUNT} točno · +{r.points} u ligi</span>
          </span>
          <span className="h-display text-[18px] tabular-nums">{r.score}</span>
        </li>
      ))}
      {notYet.length > 0 && (
        <li className="flex items-center gap-2 px-3 pb-2 pt-3 text-[13px] text-muted">
          <span className="flex -space-x-2">{notYet.slice(0, 5).map((m) => <Avatar key={m.id} name={m.display_name} size={24} />)}</span>
          Još nisu igrali: {notYet.map((m) => m.display_name).join(', ')}
        </li>
      )}
    </ol>
  );

  const podium = [standings[1], standings[0], standings[2]];
  const liga = (
    <div className="flex flex-col gap-3">
      <div className="card flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="h-display text-[18px]">{monthLabel(month)}</span>
          {finale ? (
            <span className="rounded-full bg-red/15 px-3 py-1 text-[12px] font-bold text-red-text">🔥 Finiš · dvostruki bodovi</span>
          ) : (
            <span className="text-[13px] text-muted">još {daysLeft} {daysLeft === 1 ? 'dan' : 'dana'} · finiš zadnja {FINALE_DAYS}</span>
          )}
        </div>
        {standings.length ? (
          <div className="grid grid-cols-3 items-end gap-2 text-center" aria-label="Postolje">
            {podium.map((s, k) => {
              const place = k === 1 ? 1 : k === 0 ? 2 : 3;
              const h = place === 1 ? 'h-24' : place === 2 ? 'h-16' : 'h-12';
              return (
                <div key={k} className="flex flex-col items-center gap-1.5">
                  {s ? (
                    <>
                      <Avatar name={nm(s.user_id)} size={place === 1 ? 52 : 40} ring={place === 1 ? 'gold' : undefined} />
                      <span className="line-clamp-1 max-w-full text-[13px] font-semibold">{nm(s.user_id)}</span>
                      <span className="text-[12px] tabular-nums text-muted">{s.points} b</span>
                    </>
                  ) : <span className="h-10 text-[12px] text-muted">–</span>}
                  <span className={`flex w-full animate-rise items-start justify-center rounded-t-[12px] pt-1.5 text-[16px] font-bold ${h} ${place === 1 ? 'bg-gradient-to-b from-[#f2c14e]/45 to-[#f2c14e]/10 text-[#f2c14e]' : 'bg-surface-2 text-text-soft'}`} style={{ animationDelay: `${place * 120}ms` }}>{place}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-[15px] text-text-soft">Mjesec je tek počeo. Tko prvi odigra, prvi vodi.</p>
        )}
        {myPos > 0 && leader && (
          <div className="flex flex-col gap-2 rounded-[14px] bg-surface-2 p-3">
            <div className="flex items-baseline justify-between text-[14px]">
              <span>Ti si <strong>{myPos + 1}.</strong></span>
              <span className="text-muted">{leader.points - standings[myPos].points} b do vrha</span>
            </div>
            <span className="block h-2 overflow-hidden rounded-full bg-line" aria-hidden>
              <span className="block h-full rounded-full bg-red" style={{ width: `${Math.max(4, (standings[myPos].points / Math.max(1, leader.points)) * 100)}%` }} />
            </span>
            {standings[myPos].canStillWin && <span className="text-[13px] text-ok">Još možeš do kapetanske trake ©</span>}
          </div>
        )}
        {myPos === 0 && <p className="rounded-[14px] bg-[#f2c14e]/10 p-3 text-[14px] text-[#f2c14e]">👑 Vodiš ligu{standings[1] ? ` – ${standings[0].points - standings[1].points} b ispred drugog` : ''}.</p>}
      </div>

      {standings.length > 3 && (
        <ol className="card flex flex-col p-2">
          {standings.slice(3).map((s, i) => (
            <li key={s.user_id} className={`flex min-h-[48px] items-center gap-3 rounded-[12px] px-3 ${s.user_id === profile.id ? 'bg-red/10' : ''}`}>
              <span className="w-6 text-[14px] font-bold tabular-nums text-muted">{i + 4}.</span>
              <Avatar name={nm(s.user_id)} size={28} />
              <span className="flex-1 truncate text-[14px] font-semibold">{nm(s.user_id)}<Tag id={s.user_id} /></span>
              {s.canStillWin && <span title="Još može do kapetana" className="text-[11px] font-semibold text-ok">u igri</span>}
              <span className="w-12 text-right text-[14px] font-bold tabular-nums">{s.points}</span>
            </li>
          ))}
        </ol>
      )}

      {captain?.user_id && (
        <div className="card flex items-center gap-3 border border-[#f2c14e]/25">
          <Avatar name={nm(captain.user_id)} size={40} ring="gold" />
          <span className="flex flex-col">
            <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#f2c14e]">Kapetan ovog mjeseca ©</span>
            <span className="text-[15px] font-semibold">{nm(captain.user_id)}</span>
          </span>
        </div>
      )}

      <details className="group card text-[14px] text-text-soft">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-text">
          Kako se boduje?
          <span aria-hidden className="text-muted transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <ul className="mt-3 flex flex-col gap-2 leading-relaxed">
          <li>🏁 Svaki dan: 1. mjesto 10 bodova, pa 8, 6, 5, 4, 3, 2, 1. Tko odigra, dobije barem 1.</li>
          <li>📅 Računa se tvojih {BEST_DAYS} najboljih dana – jedan propušten dan nije kraj.</li>
          <li>🔥 Zadnja {FINALE_DAYS} dana u mjesecu nose dvostruko.</li>
          <li>© Pobjednik mjeseca nosi kapetansku traku cijeli sljedeći mjesec. ⭐ Pobjednik dana nosi zvjezdicu do ponoći.</li>
        </ul>
      </details>
    </div>
  );

  const myTeamWeek = weekTeams.findIndex((t) => t.id === profile.team_id);
  const ekipe = weekTeams.length ? (
    <div className="flex flex-col gap-3">
      {pct != null && (
        <div className="card flex items-center gap-4">
          <span className="h-display text-[34px] leading-none text-ok">{pct}%</span>
          <span className="text-[14px] leading-snug text-text-soft">igrača svih ekipa danas je imalo manje bodova od tebe</span>
        </div>
      )}
      <ol className="card flex flex-col p-2">
        {weekTeams.slice(0, 8).map((t, i) => (
          <li key={t.id} className={`flex min-h-[52px] items-center gap-3 rounded-[12px] px-3 ${t.id === profile.team_id ? 'bg-red/10' : ''}`}>
            <span className="w-7 text-center text-[15px] font-bold text-muted">{MEDAL[i] ?? `${i + 1}.`}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-semibold">{t.name}</span>
              <span className="text-[12px] text-muted">igralo {t.active}/{t.size}</span>
            </span>
            <span className="w-12 text-right text-[15px] font-bold tabular-nums">{t.avg}</span>
          </li>
        ))}
        {myTeamWeek >= 8 && (
          <li className="flex min-h-[52px] items-center gap-3 rounded-[12px] bg-red/10 px-3">
            <span className="w-7 text-center text-[15px] font-bold text-muted">{myTeamWeek + 1}.</span>
            <span className="flex-1 truncate text-[15px] font-semibold">{weekTeams[myTeamWeek].name}</span>
            <span className="w-12 text-right text-[15px] font-bold tabular-nums">{weekTeams[myTeamWeek].avg}</span>
          </li>
        )}
      </ol>
      <p className="px-1 text-[12px] leading-relaxed text-muted">Bodovi ekipe = prosjek 5 najboljih članova ovaj tjedan (tko ne igra, broji se kao 0). Na ljestvici su ekipe s barem 3 člana; resetira se svakog ponedjeljka.</p>
    </div>
  ) : (
    <div className="card text-[15px] text-text-soft">Ljestvica ekipa se puni kako ekipe igraju ovaj tjedan.</div>
  );

  return (
    <div className="stagger flex flex-col gap-7">
      {/* ── Dnevni kviz ── */}
      <section className={`relative overflow-hidden rounded-[24px] border p-6 ${finished ? 'border-ok/25 bg-surface' : 'border-red/30 bg-[radial-gradient(120%_90%_at_100%_0%,rgba(208,47,60,0.32)_0%,rgba(31,31,35,1)_55%)]'}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className={`eyebrow ${finished ? 'text-ok' : ''}`}>{finished ? '✓ Odigrano danas' : 'Dnevni kviz'}</span>
            <span className="text-[14px] text-muted">{dateLabel}</span>
          </div>
          {streak > 0 && (
            <span className="flex items-center gap-1.5 rounded-full bg-bg/60 px-3 py-1.5 text-[14px] font-bold" title={`${streak} ${streak === 1 ? 'dan' : 'dana'} zaredom`}>
              🔥 {streak}<span className="sr-only"> dana zaredom</span>
            </span>
          )}
        </div>

        {finished ? (
          <div className="mt-4 flex flex-col gap-5">
            <div className="flex items-end justify-between gap-4">
              <div className="flex flex-col">
                <span className="h-display text-[56px] leading-none">{myRow!.score}</span>
                <span className="mt-1 text-[14px] text-muted">bodova · {myRow!.correct}/{answers.length} točno</span>
              </div>
              {myTodayRank >= 0 && team && (
                <div className="flex flex-col items-end">
                  <span className="h-display text-[34px] leading-none">{MEDAL[myTodayRank] ?? `${myTodayRank + 1}.`}</span>
                  <span className="mt-1 text-[13px] text-muted">od {todayRank.length} u ekipi</span>
                </div>
              )}
            </div>
            <div className="flex gap-1.5" aria-label={`${myRow!.correct} od ${answers.length} točno`}>
              {answers.map((a, i) => <span key={i} className={`h-3 flex-1 rounded-full ${TILE[a.verdict]}`} />)}
            </div>
            {pct != null && <p className="text-[14px] text-text-soft">Bolji si od <strong className="text-text">{pct}%</strong> igrača danas.</p>}
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <ShareButton text={shareText} url={`${siteUrl()}/kviz`} title="Dnevni kviz" label="Podijeli rezultat" />
              <a href={`/api/slika/dnevni?u=${profile.id}&d=${today}`} download={`dnevni-kviz-${today}.png`} aria-label="Spremi sliku za story" className="btn-ghost w-[52px] px-0">
                <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="2" width="14" height="20" rx="3" /><path d="M12 7v7M9 11l3 3 3-3" /></svg>
              </a>
            </div>
            <p className="text-center text-[13px] text-muted"><Countdown /></p>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-5">
            <h1 className="h-display text-[30px] leading-[1.1]">{myRow ? 'Nastavi gdje si stao' : 'Današnji kviz te čeka'}</h1>
            <div className="flex flex-wrap gap-2 text-[13px] font-semibold">
              <span className="rounded-full bg-bg/60 px-3 py-1.5">{daily.question_ids.length} pitanja</span>
              <span className="rounded-full bg-bg/60 px-3 py-1.5">~4 min</span>
              <span className="rounded-full bg-bg/60 px-3 py-1.5">1 pokušaj</span>
              {team && <span className="rounded-full bg-bg/60 px-3 py-1.5">bodovi za ligu</span>}
            </div>
            {playedOthers.length > 0 && (
              <div className="flex items-center gap-2.5 text-[13px] text-text-soft">
                <span className="flex -space-x-2">{playedOthers.slice(0, 5).map((id) => <Avatar key={id} name={nm(id)} size={26} />)}</span>
                {playedOthers.length === 1 ? `${nm(playedOthers[0])} je već igrao` : `${playedOthers.length} suigrača već su igrala`}
              </div>
            )}
            <Link href="/igraj/dnevni" className="btn-primary text-[17px]">{myRow ? `Nastavi · pitanje ${Math.min(myRow.current_index + 1, DAILY_COUNT)}/${DAILY_COUNT}` : 'Igraj'}</Link>
          </div>
        )}
      </section>

      {veze && (
        <section className="card flex items-center gap-3.5 p-4">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-surface-2 text-[24px]">🧩</span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-[16px] font-semibold leading-tight">Veze dana{!veze.runId && <span className="rounded-full bg-red px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-white">novo</span>}</span>
            <span className="text-[13px] text-muted">{veze.done ? `${veze.solved}/4 veze · ${veze.score} bodova · nova sutra` : veze.runId ? `U tijeku · ${veze.solved}/4 veze` : '16 pojmova, 4 skupine – ista za sve'}</span>
          </div>
          {veze.runId ? (
            <Link href={`/igraj/solo/${veze.runId}`} className={`${veze.done ? 'btn-ghost' : 'btn-primary'} btn-sm shrink-0`}>{veze.done ? 'Pogledaj' : 'Nastavi'}</Link>
          ) : (
            <form action={startSoloGame.bind(null, 'veze')}><button className="btn-primary btn-sm shrink-0">Igraj</button></form>
          )}
        </section>
      )}

      {!team && (
        <section className="card flex flex-col gap-3">
          <span className="eyebrow">Nisi u ekipi</span>
          <p className="text-[15px] leading-relaxed text-text-soft">Ligu mjeseca i kapetansku traku imaš kad si u ekipi. Otvori link za poziv od admina ekipe ili napravi svoju.</p>
          <Link href="/ekipa" className="btn-ghost w-fit">Ekipa</Link>
        </section>
      )}

      {finished && <NotifyPrompt id="daily" title="Da te podsjetimo na sutrašnji kviz?" text="Samo navečer, i samo ako ga taj dan još nisi odigrao – da ne prekineš niz." kinds={['daily', 'streak']} />}

      {team && (
        <Tabs
          label="Ljestvice"
          tabs={[
            { id: 'danas', label: 'Danas', panel: danas },
            { id: 'liga', label: 'Liga', panel: liga },
            { id: 'ekipe', label: 'Ekipe', panel: ekipe },
          ]}
        />
      )}

      {/* ── Kvizovi ekipe ── */}
      {team && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="h-display text-[20px]">Kvizovi</h2>
            <Link href="/kviz/kvizovi" className="text-[14px] font-semibold">Svi kvizovi →</Link>
          </div>
          <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0">
            <Link href="/kviz/novi" className="card card-link flex w-[220px] shrink-0 snap-start flex-col justify-between gap-6 border border-dashed border-line-strong bg-transparent p-4 text-text sm:w-auto">
              <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-red/15 text-[22px] text-red-text">+</span>
              <span className="flex flex-col gap-1">
                <span className="text-[16px] font-semibold">Napravi kviz</span>
                <span className="text-[13px] leading-snug text-muted">Pitanja, ABC, nabrajanje ili slika – ime na slici se zacrni samo.</span>
              </span>
            </Link>
            {quizzes.map((z) => (
              <Link key={z.id} href={z.mine && z.status === 'draft' ? `/kviz/novi/${z.id}` : `/kviz/ekipa/${z.id}`} className="card card-link flex w-[220px] shrink-0 snap-start flex-col justify-between gap-6 p-4 text-text sm:w-auto">
                <span className="flex items-center justify-between">
                  {z.author ? <Avatar name={z.author} size={32} /> : <span />}
                  <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${z.status === 'draft' ? 'bg-surface-2 text-muted' : z.myScore != null ? 'bg-ok/15 text-ok' : 'bg-red/15 text-red-text'}`}>
                    {z.status === 'draft' ? 'Nacrt' : z.myScore != null ? `✓ ${z.myScore} b` : z.mine ? 'Tvoj' : 'Novo'}
                  </span>
                </span>
                <span className="flex flex-col gap-1">
                  <span className="line-clamp-2 text-[16px] font-semibold leading-snug">{z.title}</span>
                  <span className="text-[13px] text-muted">{z.author ?? ''} · {z.questions} pitanja</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
