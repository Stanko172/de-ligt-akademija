import { createAdminClient } from '@/lib/supabase/admin';
import { Rekorderi } from './Rekorderi';
import { boards, gameStats } from '@/lib/game-stats';
import Link from 'next/link';
import { Avatar, PageHeader, SectionTitle } from '@/components/ui';
import { CopyButton } from '@/components/CopyButton';
import { ShareButton } from '@/components/ShareButton';
import { isTeamAdmin, requireMember } from '@/lib/auth';
import { currentCaptain, hallOfFame } from '@/lib/daily-quiz';
import { teamOverview } from '@/lib/data';
import { monthLabel } from '@/lib/league';
import { inviteUrl } from '@/lib/teams';
import { Chevron } from '@/components/Chevron';
import { levelOf } from '@/lib/xp';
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
  const [{ members, blind, questionCount }, captain, hall, { data: roles }, weekXp, stats] = await Promise.all([
    teamOverview(supabase, team.id),
    currentCaptain(team.id),
    hallOfFame(team.id),
    supabase.from('profiles').select('id,team_role,xp,duel_rating,duel_games').eq('team_id', team.id),
    teamXpThisWeek(team.id),
    createAdminClient().from('profiles').select('id').eq('team_id', team.id).then(({ data }) => gameStats((data ?? []).map((r) => r.id as string))),
  ]);
  const xpOf = new Map((roles ?? []).map((r) => [r.id, (r as { xp?: number }).xp ?? 0]));
  const potw = weekXp[0];
  const ratingOf = new Map((roles ?? []).filter((r) => ((r as { duel_games?: number }).duel_games ?? 0) > 0).map((r) => [r.id as string, (r as { duel_rating?: number }).duel_rating ?? 1000]));
  const role = new Map((roles ?? []).map((r) => [r.id, r.team_role]));
  const name = new Map(members.map((m) => [m.id, m.display_name]));

  const sorted = [...members].sort((a, b) => (xpOf.get(b.id) ?? 0) - (xpOf.get(a.id) ?? 0));
  const captainName = captain?.user_id ? name.get(captain.user_id) : null;
  const invite = admin && team.status === 'active' && (
    <section className="card flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red/15 text-[18px]">👋</span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-semibold">Pozovi u ekipu</span>
          <span className="text-[13px] text-muted">Tko otvori link, napravi račun i odmah je u ekipi.</span>
        </div>
      </div>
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
    </section>
  );

  return (
    <div className="stagger flex flex-col gap-7">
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

      {/* mala ekipa: poziv je najvažniji, pa ide gore */}
      {members.length < 4 && invite}

      {(potw || captainName) && (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="card flex flex-col gap-2 border border-ok/25 p-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ok">🏅 Igrač tjedna</span>
            {potw ? (
              <>
                <span className="flex items-center gap-2"><Avatar name={name.get(potw.user_id) ?? '?'} size={28} /><span className="truncate text-[16px] font-semibold">{name.get(potw.user_id) ?? '?'}</span></span>
                <span className="text-[12px] text-muted">+{potw.xp} XP ovaj tjedan</span>
              </>
            ) : <span className="text-[13px] text-muted">Još nitko ovaj tjedan</span>}
          </div>
          <div className="card flex flex-col gap-2 border border-[#f2c14e]/25 p-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f2c14e]">© Kapetan</span>
            {captainName ? (
              <>
                <span className="flex items-center gap-2"><Avatar name={captainName} size={28} ring="gold" /><span className="truncate text-[16px] font-semibold">{captainName}</span></span>
                <span className="text-[12px] text-muted">pobjednik prošlog mjeseca</span>
              </>
            ) : <span className="text-[13px] text-muted">Prvi na kraju mjeseca</span>}
          </div>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle count={members.length}>Članovi</SectionTitle>
        <ul className="card flex flex-col divide-y divide-line p-0">
          {sorted.map((m) => {
            const strong = m.stats.filter((s) => s.level === 'Jak').map((s) => s.topic);
            const me = m.id === profile.id;
            const lvl = levelOf(xpOf.get(m.id) ?? 0);
            const meta = `${lvl.icon} ${lvl.name} · ⚔️ ${ratingOf.get(m.id) ?? '—'}`;
            const body = (
              <>
                <Avatar name={m.display_name} size={40} ring={captain?.user_id === m.id ? 'gold' : undefined} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[16px] font-semibold">{m.display_name}</span>
                    {captain?.user_id === m.id && <span className="shrink-0 text-[12px] font-bold text-[#f2c14e]" title="Kapetan">©</span>}
                    {role.get(m.id) === 'admin' && <span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">admin</span>}
                    {me && <span className="shrink-0 text-[12px] text-muted">(ti)</span>}
                  </span>
                  <span className="truncate text-[13px] text-muted">{meta}</span>
                  {strong.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {strong.slice(0, 3).map((t) => <span key={t} className="rounded-full bg-ok/12 px-2 py-0.5 text-[11px] font-semibold text-ok">{t}</span>)}
                      {strong.length > 3 && <span className="px-1 py-0.5 text-[11px] text-muted">+{strong.length - 3}</span>}
                    </span>
                  )}
                </span>
              </>
            );
            return (
              <li key={m.id} className="flex items-center gap-1 pr-2">
                {me ? (
                  <div className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 py-3 pl-4">{body}</div>
                ) : (
                  <Link href={`/ekipa/igrac/${m.id}`} prefetch className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 rounded-[14px] py-3 pl-4 text-text transition-colors hover:bg-surface-2/60">
                    {body}
                    {!admin && <Chevron />}
                  </Link>
                )}
                {admin && !me && (
                  <details className="relative">
                    <summary aria-label={`Radnje za ${m.display_name}`} className="flex h-10 w-9 cursor-pointer list-none items-center justify-center rounded-full text-[18px] text-muted hover:bg-surface-2">⋯</summary>
                    <div className="absolute right-0 top-11 z-20 flex w-52 flex-col gap-1 rounded-[14px] border border-line bg-bg p-1.5 shadow-xl">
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
        <p className="px-1 text-[12px] text-muted"><span className="text-ok">Zeleno</span> su teme u kojima je jak. Klikni na suigrača za šesterokut i usporedbu sa sobom.</p>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Rekorderi</SectionTitle>
        <Rekorderi boards={boards(stats)} names={Object.fromEntries(members.map((m) => [m.id, m.display_name]))} meId={profile.id} />
      </section>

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

      {members.length >= 4 && invite}
    </div>
  );
}
