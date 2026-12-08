import { Avatar, PageHeader, Pill, SectionTitle } from '@/components/ui';
import { ShareButton } from '@/components/ShareButton';
import { isTeamAdmin, requireMember } from '@/lib/auth';
import { currentCaptain, hallOfFame } from '@/lib/daily-quiz';
import { teamOverview } from '@/lib/data';
import { monthLabel } from '@/lib/league';
import { inviteUrl, teamById } from '@/lib/teams';
import { newInviteCode, removeFromTeam, setTeamRole, startOwnTeam } from './actions';

export const dynamic = 'force-dynamic';

export default async function Ekipa() {
  const { supabase, profile } = await requireMember();
  const team = await teamById(profile.team_id);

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
  const [{ members, blind, questionCount }, captain, hall, { data: roles }] = await Promise.all([
    teamOverview(supabase, team.id),
    currentCaptain(team.id),
    hallOfFame(team.id),
    supabase.from('profiles').select('id,team_role').eq('team_id', team.id),
  ]);
  const role = new Map((roles ?? []).map((r) => [r.id, r.team_role]));
  const name = new Map(members.map((m) => [m.id, m.display_name]));

  return (
    <div className="stagger flex flex-col gap-8">
      <PageHeader title={team.name} description={`${members.length} ${members.length === 1 ? 'član' : 'članova'}. Tko pokriva što.`} />

      {team.status === 'pending' && (
        <section className="card border border-warn/30 text-[15px] text-text-soft">
          <span className="eyebrow text-warn">Čeka odobrenje</span>
          <p className="mt-1.5">Ekipa je napravljena i ti već možeš igrati. Link za poziv proradi čim ekipu odobrimo – obično isti dan.</p>
        </section>
      )}

      {admin && team.status === 'active' && (
        <section className="card flex flex-col gap-3">
          <span className="eyebrow">Pozovi u ekipu</span>
          <p className="text-[15px] text-text-soft">Pošalji link u WhatsApp grupu: tko ga otvori, napravi račun i odmah je u ekipi.</p>
          <code className="overflow-x-auto rounded-[10px] bg-surface-2 px-3 py-2 text-[13px] text-text-soft">{inviteUrl(team.invite_code)}</code>
          <div className="flex flex-wrap gap-2">
            <ShareButton text={`Pridruži se ekipi ${team.name} u De Ligt Akademiji – dnevni kviz, liga i dueli:`} url={inviteUrl(team.invite_code)} title={team.name} label="Pošalji link" />
            <form action={newInviteCode}><button className="btn-ghost">Novi link (stari prestaje vrijediti)</button></form>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle count={members.length}>Članovi</SectionTitle>
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {members.map((m) => {
            const strong = m.stats.filter((s) => s.level === 'Jak').map((s) => s.topic);
            const solid = m.stats.filter((s) => s.level === 'Solidno').map((s) => s.topic);
            return (
              <li key={m.id} className="card flex flex-col gap-3 p-4">
                <span className="flex items-center gap-3">
                  <Avatar name={m.display_name} size={38} />
                  <span className="flex-1 text-[16px] font-semibold">{m.display_name}{captain?.user_id === m.id ? ' ©' : ''}</span>
                  {role.get(m.id) === 'admin' && <Pill tone="info">Admin</Pill>}
                </span>
                {strong.length || solid.length ? (
                  <span className="flex flex-wrap gap-1.5">
                    {strong.map((t) => <Pill key={t} tone="ok">{t}</Pill>)}
                    {solid.map((t) => <Pill key={t} tone="info">{t}</Pill>)}
                  </span>
                ) : (
                  <span className="text-[13px] text-muted">Tek se zagrijava</span>
                )}
                {admin && m.id !== profile.id && (
                  <div className="flex flex-wrap gap-2 border-t border-line pt-2.5">
                    <form action={setTeamRole.bind(null, m.id, role.get(m.id) === 'admin' ? 'member' : 'admin')}>
                      <button className="btn-ghost btn-xs">{role.get(m.id) === 'admin' ? 'Makni admina' : 'Postavi za admina'}</button>
                    </form>
                    <form action={removeFromTeam.bind(null, m.id)}><button className="btn-ghost btn-xs text-red-text">Makni iz ekipe</button></form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-[12px] text-muted"><span className="text-ok">Zeleno</span> je jak, bijelo solidno.</p>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Kuća slavnih</SectionTitle>
        {hall.length ? (
          <ul className="card flex flex-col p-0">
            {hall.map((h) => (
              <li key={h.month} className="flex min-h-[50px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0">
                <span className="flex-1 text-[15px] text-text-soft">{monthLabel(h.month.slice(0, 7))}</span>
                <span className="text-[15px] font-semibold">{h.user_id ? name.get(h.user_id) ?? 'bivši član' : '–'} ©</span>
                <span className="w-14 text-right text-[13px] tabular-nums text-muted">{h.points} b</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card text-[15px] text-text-soft">Prvi kapetan dobiva traku © na kraju ovog mjeseca. Liga je na kartici Kviz.</p>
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
