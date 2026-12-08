import Link from 'next/link';
import { Countdown } from '@/components/Countdown';
import { ShareButton } from '@/components/ShareButton';
import { Avatar, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { currentCaptain, DAILY_COUNT, getOrCreateDaily, myDailyHistory, percentileToday, teamPlays, teamsThisWeek, type Answer } from '@/lib/daily-quiz';
import { dayStreak, isFinaleDay, localDay, monthLabel, monthStandings, rankDay } from '@/lib/league';
import { createAdminClient } from '@/lib/supabase/admin';
import { siteUrl, teamById, teamMembers } from '@/lib/teams';
import { teamQuizList } from '@/lib/team-quiz';

export const dynamic = 'force-dynamic';

const EMOJI = { correct: '🟩', partial: '🟨', wrong: '🟥' } as const;

export default async function Kviz() {
  const { profile } = await requireMember();
  const today = localDay();
  const month = today.slice(0, 7);
  const [daily, team, members, history, captain, weekTeams, quizzes] = await Promise.all([
    getOrCreateDaily(today),
    teamById(profile.team_id),
    teamMembers(profile.team_id),
    myDailyHistory(profile.id),
    currentCaptain(profile.team_id),
    teamsThisWeek(),
    teamQuizList(profile.team_id, profile.id),
  ]);
  const admin = createAdminClient();
  const { data: myRow } = await admin.from('daily_plays').select('*').eq('day', today).eq('user_id', profile.id).maybeSingle();
  const finished = !!myRow?.finished_at;
  const answers = (myRow?.answers ?? []) as Answer[];
  const plays = profile.team_id ? await teamPlays(profile.team_id, `${month}-01`, today) : [];
  const { data: startedToday } = profile.team_id
    ? await admin.from('daily_plays').select('user_id,finished_at').eq('day', today).eq('team_id', profile.team_id)
    : { data: [] };

  const name = new Map(members.map((m) => [m.id, m.display_name]));
  const todayRank = rankDay(plays.filter((p) => p.day === today));
  const star = todayRank[0]?.user_id;
  const standings = monthStandings(plays, month, today);
  const myPos = standings.findIndex((s) => s.user_id === profile.id);
  const leader = standings[0];
  const streak = dayStreak(history.map((h) => h.day), today);
  const pct = finished ? await percentileToday(myRow!.score, today) : null;
  const myTeamWeek = weekTeams.findIndex((t) => t.id === profile.team_id);
  const playedNames = (startedToday ?? []).filter((r) => r.finished_at && r.user_id !== profile.id).map((r) => name.get(r.user_id)).filter(Boolean) as string[];
  const notYet = members.filter((m) => !(startedToday ?? []).some((r) => r.user_id === m.id && r.finished_at));
  const rawDate = new Date().toLocaleDateString('hr-HR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Sarajevo' });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  const dayNo = `${Number(today.slice(8))}.${Number(today.slice(5, 7))}.`;
  const emoji = answers.map((a) => EMOJI[a.verdict]).join('');
  const shareText = `De Ligt Akademija · Dnevni kviz ${dayNo}\n${emoji} · ${myRow?.score ?? 0} b${pct != null ? ` · bolji od ${pct}% igrača` : ''}`;
  const finale = isFinaleDay(today);
  const C = (id: string | null | undefined) => (id && captain?.user_id === id ? ' ©' : '');
  const S = (id: string | null | undefined) => (id && star === id ? ' ⭐' : '');

  return (
    <div className="stagger flex flex-col gap-8">
      {/* ── Dnevni kviz ── */}
      <section className={`card relative flex flex-col gap-5 overflow-hidden p-6 ${finished ? 'border border-ok/25' : ''}`}>
        {!finished && <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-red/15 blur-3xl" />}
        <div className="relative flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <span className={`eyebrow ${finished ? 'text-ok' : ''}`}>{finished ? '✓ Dnevni kviz' : 'Dnevni kviz'} · <span className="normal-case">{dateLabel}</span></span>
            {finished ? (
              <>
                <h1 className="h-display text-[34px] leading-none">{myRow!.score} <span className="text-[20px] text-muted">bodova</span></h1>
                <p className="text-[22px] tracking-[0.15em]" aria-label={`${myRow!.correct} od ${DAILY_COUNT} točno`}>{emoji}</p>
                <p className="text-[15px] text-text-soft">
                  {myRow!.correct}/{answers.length} točno{pct != null ? ` · bolji si od ${pct}% igrača danas` : ''}
                </p>
              </>
            ) : (
              <>
                <h1 className="h-display text-[28px] leading-tight">{myRow ? `Nastavi · pitanje ${Math.min(myRow.current_index + 1, DAILY_COUNT)}/${DAILY_COUNT}` : `${daily.question_ids.length} pitanja · oko 4 min`}</h1>
                <p className="text-[14px] text-muted">Isti kviz za sve, samo jedan pokušaj. Brži točan odgovor = više bodova.</p>
              </>
            )}
          </div>
          {streak > 0 && (
            <span className="flex shrink-0 flex-col items-center rounded-[14px] bg-surface-2 px-3 py-2 text-center">
              <span className="h-display text-[22px] leading-none">🔥 {streak}</span>
              <span className="text-[11px] text-muted">{streak === 1 ? 'dan' : 'dana'} zaredom</span>
            </span>
          )}
        </div>
        {finished ? (
          <div className="relative flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <ShareButton text={shareText} url={`${siteUrl()}/kviz`} title="Dnevni kviz" label="Podijeli rezultat" />
              <a href={`/api/slika/dnevni?u=${profile.id}&d=${today}`} download={`dnevni-kviz-${today}.png`} className="btn-ghost">Slika za story</a>
            </div>
            <p className="text-center text-[13px] text-muted"><Countdown /></p>
          </div>
        ) : (
          <div className="relative flex flex-col gap-2">
            <Link href="/igraj/dnevni" className="btn-primary">{myRow ? 'Nastavi' : 'Kreni'}</Link>
            {playedNames.length > 0 && <p className="text-[13px] text-muted">Već odigrali: {playedNames.join(', ')}. Njihove bodove vidiš kad odigraš.</p>}
          </div>
        )}
      </section>

      {!team && (
        <section className="card flex flex-col gap-2">
          <span className="eyebrow">Nisi u ekipi</span>
          <p className="text-[15px] text-text-soft">Ligu mjeseca i kapetansku traku imaš kad si u ekipi. Otvori link za poziv koji ti pošalje admin ekipe ili napravi svoju na kartici Ekipa.</p>
          <Link href="/ekipa" className="btn-ghost w-fit">Ekipa</Link>
        </section>
      )}

      {team && (
        <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
          {/* ── Danas u ekipi ── */}
          <section className="flex flex-col gap-3">
            <SectionTitle>Danas u ekipi</SectionTitle>
            {finished ? (
              <ol className="card flex flex-col p-0">
                {todayRank.map((r) => (
                  <li key={r.user_id} className={`flex min-h-[54px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 ${r.user_id === profile.id ? 'bg-red/8' : ''}`}>
                    <span className="w-6 text-[15px] font-bold tabular-nums text-muted">{r.rank}.</span>
                    <span className="flex-1 text-[15px] font-semibold">{name.get(r.user_id) ?? '?'}{C(r.user_id)}{S(r.user_id)}</span>
                    <span className="text-[13px] text-muted">{r.correct}/{DAILY_COUNT}</span>
                    <span className="w-14 text-right text-[15px] font-bold tabular-nums">{r.score}</span>
                  </li>
                ))}
                {notYet.map((m) => (
                  <li key={m.id} className="flex min-h-[48px] items-center gap-3 border-b border-line px-4 py-2 text-muted last:border-b-0">
                    <span className="w-6" />
                    <span className="flex-1 text-[15px]">{m.display_name}{C(m.id)}</span>
                    <span className="text-[13px]">još nije igrao</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="card text-[15px] text-text-soft">Rezultate ekipe vidiš kad odigraš današnji kviz. 🤐</div>
            )}
          </section>

          {/* ── Liga mjeseca ── */}
          <section className="flex flex-col gap-3">
            <SectionTitle actions={finale ? <span className="rounded-full bg-red/15 px-2.5 py-0.5 text-[12px] font-bold text-red-text">Finiš · dvostruki bodovi</span> : undefined}>
              Liga · {monthLabel(month)}
            </SectionTitle>
            <div className="card flex flex-col gap-4">
              {standings.length ? (
                <>
                  <ol className="grid grid-cols-3 items-end gap-2 text-center" aria-label="Postolje">
                    {[1, 0, 2].map((k) => {
                      const s = standings[k];
                      const h = k === 0 ? 'h-20' : k === 1 ? 'h-14' : 'h-10';
                      return (
                        <li key={k} className="flex flex-col items-center gap-1.5">
                          {s ? (
                            <>
                              <Avatar name={name.get(s.user_id) ?? '?'} size={k === 0 ? 48 : 38} />
                              <span className="line-clamp-1 text-[13px] font-semibold">{name.get(s.user_id) ?? '?'}</span>
                              <span className="text-[12px] text-muted tabular-nums">{s.points} b</span>
                            </>
                          ) : <span className="text-[12px] text-muted">–</span>}
                          <span className={`w-full rounded-t-[10px] ${h} ${k === 0 ? 'bg-red/30' : 'bg-surface-2'} flex items-start justify-center pt-1 text-[14px] font-bold`}>{k + 1}.</span>
                        </li>
                      );
                    })}
                  </ol>
                  {myPos >= 0 ? (
                    <p className="text-[15px] text-text-soft">
                      {myPos === 0 ? <>Vodiš! <strong className="text-text">{standings[0].points} b</strong>{standings[1] ? `, ${standings[0].points - standings[1].points} ispred drugog.` : '.'}</>
                        : <>Ti si <strong className="text-text">{myPos + 1}.</strong> s {standings[myPos].points} b, {leader.points - standings[myPos].points} iza vrha.{standings[myPos].canStillWin ? ' Još možeš do kapetanske trake ©.' : ''}</>}
                    </p>
                  ) : (
                    <p className="text-[15px] text-text-soft">Odigraj današnji kviz i uđi u ligu.</p>
                  )}
                  {standings.filter((s, i) => i >= 3 && s.canStillWin && s.user_id !== profile.id).length > 0 && (
                    <p className="text-[13px] text-muted">Još mogu do kapetana: {standings.filter((s, i) => i >= 3 && s.canStillWin && s.user_id !== profile.id).map((s) => name.get(s.user_id)).join(', ')}</p>
                  )}
                </>
              ) : (
                <p className="text-[15px] text-text-soft">Mjesec je tek počeo. Tko prvi odigra, prvi vodi.</p>
              )}
              {captain?.user_id && <p className="rounded-[12px] bg-surface-2 px-3 py-2 text-[14px]">Kapetan ovog mjeseca: <strong>{name.get(captain.user_id) ?? 'bivši član'} ©</strong></p>}
              <details className="text-[13px] text-muted">
                <summary className="cursor-pointer font-semibold">Kako se boduje?</summary>
                <p className="mt-2 leading-relaxed">Svaki dan se ekipa rangira po bodovima iz kviza: 1. mjesto 10, pa 8, 6, 5, 4, 3, 2, 1; svatko tko odigra dobije barem 1. Računa se tvojih 20 najboljih dana. Zadnja 3 dana u mjesecu nose dvostruko. Pobjednik mjeseca nosi kapetansku traku © cijeli sljedeći mjesec, a pobjednik dana zvjezdicu ⭐ do ponoći.</p>
              </details>
            </div>
          </section>
        </div>
      )}

      {/* ── Ekipe ovaj tjedan ── */}
      {weekTeams.length > 1 && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Ekipe ovaj tjedan</SectionTitle>
          <ol className="card flex flex-col p-0">
            {weekTeams.slice(0, 5).map((t, i) => (
              <li key={t.id} className={`flex min-h-[50px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 ${t.id === profile.team_id ? 'bg-red/8' : ''}`}>
                <span className="w-6 text-[15px] font-bold text-muted">{i + 1}.</span>
                <span className="flex-1 text-[15px] font-semibold">{t.name}</span>
                <span className="text-[14px] tabular-nums text-text-soft">prosjek {t.avg}</span>
              </li>
            ))}
            {myTeamWeek >= 5 && (
              <li className="flex min-h-[50px] items-center gap-3 bg-red/8 px-4 py-2">
                <span className="w-6 text-[15px] font-bold text-muted">{myTeamWeek + 1}.</span>
                <span className="flex-1 text-[15px] font-semibold">{weekTeams[myTeamWeek].name}</span>
                <span className="text-[14px] tabular-nums text-text-soft">prosjek {weekTeams[myTeamWeek].avg}</span>
              </li>
            )}
          </ol>
        </section>
      )}

      {/* ── Kvizovi ekipe ── */}
      {team && (
        <section className="flex flex-col gap-3">
          <SectionTitle actions={<Link href="/kviz/novi" className="text-[14px] font-semibold">+ Napravi kviz</Link>}>Kvizovi ekipe</SectionTitle>
          {quizzes.length ? (
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {quizzes.map((z) => (
                <li key={z.id}>
                  <Link href={`/kviz/ekipa/${z.id}`} className="card card-link flex h-full flex-col gap-1.5 p-4 text-text">
                    <span className="text-[16px] font-semibold">{z.title}</span>
                    <span className="text-[13px] text-muted">{z.author ? `${z.author} · ` : ''}{z.questions} pitanja{z.status === 'draft' ? ' · nacrt' : ''}</span>
                    <span className={`text-[13px] font-semibold ${z.myScore != null ? 'text-ok' : 'text-red-text'}`}>{z.myScore != null ? `✓ Odigrano · ${z.myScore} b` : z.mine && z.status === 'draft' ? 'Uredi i objavi' : 'Igraj'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="card text-[15px] text-text-soft">Napravi kviz za ekipu: otvorena pitanja, ABC, nabrajanje ili slika (npr. screenshot karijere ili grb – ime se zacrni samo).</div>
          )}
        </section>
      )}
    </div>
  );
}
