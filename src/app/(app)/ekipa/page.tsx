import Link from 'next/link';
import { Avatar, PageHeader, Pill, SectionTitle } from '@/components/ui';
import { ratingTier } from '@/lib/rating';
import { CopyButton } from '@/components/CopyButton';
import { ShareButton } from '@/components/ShareButton';
import { isTeamAdmin, requireMember } from '@/lib/auth';
import { currentCaptain, hallOfFame } from '@/lib/daily-quiz';
import { teamOverview } from '@/lib/data';
import { monthLabel } from '@/lib/league';
import { inviteUrl } from '@/lib/teams';
import { LevelChip } from '@/components/LevelCard';
import { teamXpThisWeek } from '@/lib/xp-server';
import { newInviteCode, removeFromTeam, setTeamRole, startOwnTeam } from './actions';

export const dynamic = 'force-dynamic';

export default async function Ekipa() {
  const { supabase, profile, team } = await requireMember();

  if (!team) {
    return (
      <div className="stagger flex flex-col gap-8">
        <PageHeader title="Ekipa" description="Nisi ni u jednoj ekipi." />
        <section className="card flex flex-col gap-3">
          <p className="text-[15px] leading-relaxed text-text-soft">Pridruži se ekipi preko linka koji ti pošalje njen admin, ili napravi svoju i pozovi prijatelje.</p>
          <form action={startOwnTeam} className="flex flex-col gap-3 sm:flex-row">
            <input name="team" required maxLength={40} placeholder="Ime nove ekipe" aria-label="Ime nove ekipe" className="field min-h-12 flex-1 bg-bg" />
            <button className="btn-primary">Napravi ekipu</button>
          </form>
        </section>
      </div>
    );
  }

  const admin = isTeamAdmin(profile);
  const [{ members, blind, questionCount }, captain, hall, { data: roles }, weekXp] = await Promise.all([
    teamOverview(supabase, team.id),
    currentCaptain(team.id),
    hallOfFame(team.id),
    supabase.from('profiles').select('id,team_role,xp,duel_rating,duel_games').eq('team_id', team.id),
    teamXpThisWeek(team.id),
  ]);
  const xpOf = new Map((roles ?? []).map((r) => [r.id, (r as { xp?: number }).xp ?? 0]));
  const potw = weekXp[0];
  const ladder = (roles ?? [])
    .filter((r) => ((r as { duel_games?: number }).duel_games ?? 0) > 0)
    .map((r) => ({ id: r.id as string, rating: (r as { duel_rating?: number }).duel_rating ?? 1000 }))
    .sort((a, b) => b.rating - a.rating);
  const role = new Map((roles ?? []).map((r) => [r.id, r.team_role]));
  const name = new Map(members.map((m) => [m.id, m.display_name]));

  return (
    <div className="stagger flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="h-display text-[28px] leading-tight">{team.name}</h1>
        <div className="flex items-center gap-3">
          <span className="flex -space-x-2">{members.slice(0, 6).map((m) => <Avatar key={m.id} name={m.display_name} size={30} />)}</span>
          <span className="text-[14px] text-muted">{members.length} {members.length === 1 ? 'član' : 'članova'}</span>
        </div>
      </header>

      {team.status === 'pending' && (
        <section className="card flex gap-3 border border-warn/30">
          <span aria-hidden className="text-[22px]">⏳</span>
          <p className="text-[15px] leading-relaxed text-text-soft"><strong className="text-text">Ekipa čeka odobrenje.</strong> Ti već možeš igrati, a link za poziv proradi čim je odobrimo – obično isti dan.</p>
        </section>
      )}

      {admin && team.status === 'active' && (
        <section className="relative overflow-hidden rounded-[24px] border border-red/30 bg-[radial-gradient(120%_90%_at_100%_0%,rgba(208,47,60,0.25)_0%,rgba(31,31,35,1)_60%)] p-5">
          <div className="flex flex-col gap-3">
            <span className="eyebrow">Pozovi u ekipu</span>
            <p className="text-[15px] leading-relaxed text-text-soft">Pošalji link u vašu WhatsApp grupu. Tko ga otvori, napravi račun i odmah je u ekipi.</p>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <ShareButton text={`Pridruži se ekipi ${team.name} u De Ligt Akademiji – dnevni kviz, liga i dueli:`} url={inviteUrl(team.invite_code)} title={team.name} label="Pošalji link" />
              <CopyButton value={inviteUrl(team.invite_code)} />
            </div>
            <details className="text-[13px] text-muted">
              <summary className="w-fit cursor-pointer">Link je procurio?</summary>
              <form action={newInviteCode} className="mt-2 flex items-center gap-3">
                <span>Napravi novi – stari prestaje vrijediti.</span>
                <button className="btn-ghost btn-xs">Novi link</button>
              </form>
            </details>
          </div>
        </section>
      )}

      {potw && (
        <section className="card flex items-center gap-4 border border-ok/25">
          <Avatar name={name.get(potw.user_id) ?? '?'} size={52} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ok">Igrač tjedna</span>
            <span className="h-display text-[20px] leading-tight">{name.get(potw.user_id) ?? '?'}</span>
            <span className="text-[13px] text-muted">+{potw.xp} XP ovaj tjedan{weekXp[1] ? ` · drugi: ${name.get(weekXp[1].user_id) ?? '?'} (+${weekXp[1].xp})` : ''}</span>
          </div>
          <span aria-hidden className="text-[30px]">🏅</span>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle count={members.length}>Članovi</SectionTitle>
        <ul className="card flex flex-col p-2">
          {members.map((m) => {
            const strong = m.stats.filter((s) => s.level === 'Jak').map((s) => s.topic);
            const solid = m.stats.filter((s) => s.level === 'Solidno').map((s) => s.topic);
            return (
              <li key={m.id} className="flex items-start gap-3 rounded-[14px] px-3 py-3">
                <Avatar name={m.display_name} size={40} ring={captain?.user_id === m.id ? 'gold' : undefined} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex flex-wrap items-center gap-2">
                    {m.id === profile.id ? <span className="text-[16px] font-semibold">{m.display_name}</span> : <Link href={`/ekipa/igrac/${m.id}`} className="text-[16px] font-semibold text-text underline decoration-line-strong underline-offset-4 hover:decoration-text">{m.display_name}</Link>}
                    {captain?.user_id === m.id && <span className="rounded-full bg-[#f2c14e]/15 px-2 py-0.5 text-[11px] font-bold text-[#f2c14e]">© Kapetan</span>}
                    {role.get(m.id) === 'admin' && <Pill tone="info">Admin</Pill>}
                    {m.id === profile.id && <span className="text-[12px] text-muted">(ti)</span>}
                    <LevelChip xp={xpOf.get(m.id) ?? 0} />
                  </span>
                  {strong.length || solid.length ? (
                    <span className="flex flex-wrap gap-1.5">
                      {strong.map((t) => <Pill key={t} tone="ok">{t}</Pill>)}
                      {solid.map((t) => <Pill key={t} tone="info">{t}</Pill>)}
                    </span>
                  ) : (
                    <span className="text-[13px] text-muted">Tek se zagrijava</span>
                  )}
                </div>
                {admin && m.id !== profile.id && (
                  <details className="relative">
                    <summary aria-label={`Radnje za ${m.display_name}`} className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-full text-[18px] text-muted hover:bg-surface-2">⋯</summary>
                    <div className="absolute right-0 top-10 z-20 flex w-52 flex-col gap-1 rounded-[14px] border border-line bg-bg p-1.5 shadow-xl">
                      <form action={setTeamRole.bind(null, m.id, role.get(m.id) === 'admin' ? 'member' : 'admin')}>
                        <button className="w-full rounded-[10px] px-3 py-2.5 text-left text-[14px] hover:bg-surface">{role.get(m.id) === 'admin' ? 'Makni admin prava' : 'Postavi za admina'}</button>
                      </form>
                      <form action={removeFromTeam.bind(null, m.id)}>
                        <button className="w-full rounded-[10px] px-3 py-2.5 text-left text-[14px] text-red-text hover:bg-surface">Makni iz ekipe</button>
                      </form>
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
        <p className="px-1 text-[12px] text-muted"><span className="text-ok">Zeleno</span> je jaka tema, bijelo solidna. Klikni na ime za šesterokut i usporedbu sa sobom.</p>
      </section>

      {ladder.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle>⚔️ Rejting dvoboja</SectionTitle>
          <ol className="card flex flex-col p-0">
            {ladder.map((r, i) => (
              <li key={r.id} className={`flex min-h-[52px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0 ${r.id === profile.id ? 'bg-red/8' : ''}`}>
                <span className="w-6 text-[15px] font-bold text-muted">{i + 1}.</span>
                <Avatar name={name.get(r.id) ?? '?'} size={30} />
                <span className="flex-1 truncate text-[15px] font-semibold">{name.get(r.id) ?? '?'}</span>
                <span className="text-[12px] text-muted">{ratingTier(r.rating).icon}</span>
                <span className="w-14 text-right text-[16px] font-bold tabular-nums">{r.rating}</span>
              </li>
            ))}
          </ol>
          <p className="px-1 text-[12px] text-muted">Pobjeda nad jačim donosi više, poraz od slabijeg više oduzima. Kreće se od 1000.</p>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle>Kuća slavnih</SectionTitle>
        {hall.length ? (
          <ul className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {hall.map((h) => (
              <li key={h.month} className="card flex min-w-[150px] shrink-0 flex-col items-center gap-2 border border-[#f2c14e]/20 p-4 text-center">
                <span aria-hidden className="text-[26px]">🏆</span>
                <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#f2c14e]">{monthLabel(h.month.slice(0, 7))}</span>
                <span className="text-[15px] font-semibold">{h.user_id ? name.get(h.user_id) ?? 'bivši član' : '–'}</span>
                <span className="text-[12px] tabular-nums text-muted">{h.points} b</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card text-[15px] text-text-soft">🏆 Prvi kapetan dobiva traku © na kraju ovog mjeseca. Liga je na kartici Kviz.</p>
        )}
      </section>

      <section className={`card flex flex-col gap-3 ${blind.length ? 'border border-warn/25' : 'border border-ok/25'}`}>
        <span className={`eyebrow ${blind.length ? 'text-warn' : 'text-ok'}`}>{blind.length ? 'Slijepe točke' : '✓ Sve pokriveno'}</span>
        {blind.length ? (
          <>
            <p className="text-[15px] leading-relaxed text-text-soft">Teme u kojima još nitko nije barem solidan:</p>
            <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {blind.map((t) => (
                <li key={t} className="flex justify-between gap-3 text-[15px]"><span className="font-semibold">{t}</span><span className="text-[13px] text-muted">{questionCount.get(t)} pitanja</span></li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-[15px] text-text-soft">Svaku temu netko pokriva. Bravo ekipa.</p>
        )}
      </section>
    </div>
  );
}
