import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { featureLabel, gameLabel } from '@/lib/analytics';
import { insights, type Analytics } from '@/lib/analytics-insights';
import { createAdminClient } from '@/lib/supabase/admin';
import { EmptyState, PageHeader, Pill, SectionTitle } from '../_components/ui';
import { ActiveChart } from './ActiveChart';
import { markFeedbackSeen, setTeamDemo, toggleTestPhase } from './actions';
import { isTestPhase } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const PERIODS = [7, 30, 90] as const;
const BLUE = '#338ced';
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const osoba = (n: number) => `${n} ${n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 'osobe' : 'osoba'}`;

function ago(iso: string | null) {
  if (!iso) return '—';
  const d = (Date.now() - new Date(iso).getTime()) / 864e5;
  if (d < 1 / 24) return 'upravo';
  if (d < 1) return `prije ${Math.round(d * 24)} h`;
  if (d < 2) return 'jučer';
  return `prije ${Math.round(d)} d`;
}

/** Promjena u odnosu na prethodno razdoblje: strelica + postotak, uvijek uz riječi, ne samo bojom. */
function Change({ now, prev }: { now: number; prev: number }) {
  if (!prev) return now ? <span className="text-[12px] text-muted">novo</span> : null;
  const c = pct(now - prev, prev);
  if (Math.abs(c) < 5) return <span className="text-[12px] text-muted">≈ isto</span>;
  return <span className={`text-[12px] font-semibold ${c > 0 ? 'text-ok' : 'text-warn'}`}>{c > 0 ? '▲' : '▼'} {Math.abs(c)} %</span>;
}

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card flex flex-col gap-1 p-4">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="h-display text-[30px] leading-tight">{value}</span>
      {sub && <span className="text-[12px] text-muted">{sub}</span>}
    </div>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  const w = max ? Math.max(value ? 3 : 0, (value / max) * 100) : 0;
  return (
    <span className="block h-2 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden>
      <span className="block h-full rounded-full" style={{ width: `${w}%`, background: BLUE }} />
    </span>
  );
}

export default async function Analitika({ searchParams }: { searchParams: Promise<{ dana?: string; demo?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.dana) as (typeof PERIODS)[number]) ? Number(sp.dana) : 30;
  const demo = sp.demo === '1';
  const [{ data, error }, testPhase] = await Promise.all([
    createAdminClient().rpc('admin_analytics', { p_days: days, p_demo: demo }),
    isTestPhase(),
  ]);
  if (error || !data) return <EmptyState title="Analitika se nije učitala" text={error?.message} />;
  const a = data as Analytics;
  const { kpi } = a;
  const tips = insights(a);
  const href = (o: { dana?: number; demo?: boolean }) => `/admin/analitika?dana=${o.dana ?? days}${(o.demo ?? demo) ? '&demo=1' : ''}`;

  const features = a.features.filter((f) => !f.feature.startsWith('stranica:'));
  const maxUsers = Math.max(1, ...features.map((f) => f.users));
  const fn = a.funnel;
  const funnel = [
    { label: 'Registrirali se', n: fn.registered },
    { label: 'Odigrali išta', n: fn.played },
    { label: 'Vratili se drugi dan', n: fn.returned },
    { label: 'Vratili se nakon tjedan dana', n: fn.week2 },
    { label: 'Aktivni zadnjih 7 dana', n: fn.active7 },
  ];
  const dev = a.devices;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Analitika"
        description="Tko koristi aplikaciju, što igraju, gdje odustaju i što kažu. Brojke se računaju iz same aplikacije, bez vanjskih servisa."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Razdoblje" className="segmented w-fit">
          {PERIODS.map((p) => (
            <Link key={p} href={href({ dana: p })} role="tab" aria-selected={p === days} className="segment">{p} dana</Link>
          ))}
        </div>
        <Link href={href({ demo: !demo })} className="text-[14px] text-muted hover:text-text">
          {demo ? '✓ Uključene demo ekipe' : 'Demo ekipe isključene'} <span className="underline">{demo ? 'isključi' : 'uključi'}</span>
        </Link>
      </div>

      <section className="flex flex-col gap-3">
        <SectionTitle>Na što paziti</SectionTitle>
        {tips.length ? (
          <ul className="card flex flex-col gap-2.5">
            {tips.map((t, i) => (
              <li key={i} className="flex items-start gap-3 text-[15px] leading-snug text-text-soft">
                <Pill tone={t.tone}>{t.tone === 'ok' ? 'Dobro' : t.tone === 'bad' ? 'Pazi' : t.tone === 'warn' ? 'Pogledaj' : 'Info'}</Pill>
                <span>{t.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card text-[15px] text-text-soft">Ništa posebno. S malo korisnika zaključci dolaze tek kad se skupi više igranja.</p>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Aktivni danas" value={kpi.dau} sub="zadnja 24 sata" />
        <Tile label="Aktivni 7 dana" value={kpi.wau} sub={<>prošli tjedan {kpi.wau_prev} · <Change now={kpi.wau} prev={kpi.wau_prev} /></>} />
        <Tile label="Aktivni 30 dana" value={kpi.mau} sub={`od ${kpi.users} korisnika`} />
        <Tile label={`Novi korisnici (${days} d)`} value={kpi.users_new} sub={<>prije {kpi.users_new_prev} · <Change now={kpi.users_new} prev={kpi.users_new_prev} /></>} />
        <Tile label="Ekipe" value={kpi.teams} sub={`${kpi.teams_new} novih u ${days} d`} />
        <Tile label="Ocjena testera" value={a.rating.avg ?? '—'} sub={a.rating.n ? `${a.rating.n} ocjena · 1–5` : 'još nema ocjena'} />
        <Tile label="Prijave pitanja" value={a.flags} sub={`u ${days} d`} />
        <Tile label="Greške u pregledniku" value={kpi.errors} sub={`u ${days} d`} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Aktivni po danu</SectionTitle>
        <div className="card p-4"><ActiveChart series={a.series} /></div>
        <p className="text-[13px] text-muted">„Aktivan” znači da je taj dan nešto igrao, trenirao ili otvorio aplikaciju.</p>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Što se koristi ({days} dana)</SectionTitle>
        {features.length ? (
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[560px] text-left text-[14px]">
              <thead className="text-[12px] uppercase tracking-[0.06em] text-muted">
                <tr className="border-b border-line">
                  <th className="px-4 py-3 font-semibold">Dio aplikacije</th>
                  <th className="w-[30%] px-4 py-3 font-semibold">Igrača</th>
                  <th className="px-4 py-3 text-right font-semibold">Korištenja</th>
                  <th className="px-4 py-3 text-right font-semibold">Prije</th>
                  <th className="px-4 py-3 text-right font-semibold">Zadnje</th>
                </tr>
              </thead>
              <tbody>
                {features.map((f) => (
                  <tr key={f.feature} className="border-b border-line last:border-b-0">
                    <td className="px-4 py-2.5 font-semibold text-text">{featureLabel(f.feature)}</td>
                    <td className="px-4 py-2.5"><span className="flex items-center gap-2"><Bar value={f.users} max={maxUsers} /><span className="w-6 text-right tabular-nums">{f.users}</span></span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{f.uses}</td>
                    <td className="px-4 py-2.5 text-right"><Change now={f.uses} prev={f.uses_prev} /></td>
                    <td className="px-4 py-2.5 text-right text-muted">{ago(f.last)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title="Još nema korištenja" />}
        <p className="text-[13px] text-muted">„Prije” uspoređuje s prethodnih {days} dana. Dio koji gotovo nitko ne koristi kandidat je za izbacivanje ili bolje mjesto u izborniku.</p>
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <SectionTitle>Mini igre: dovrše li ih</SectionTitle>
          {a.games.length ? (
            <ul className="card flex flex-col gap-3">
              {a.games.map((g) => {
                const p = pct(g.finished, g.started);
                return (
                  <li key={g.game} className="flex flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-3 text-[14px]">
                      <span className="font-semibold">{gameLabel(g.game)}</span>
                      <span className="text-muted">{g.finished}/{g.started} · {g.users} igrača · <span className={p < 70 ? 'font-semibold text-warn' : 'text-text-soft'}>{p} %{p < 70 ? ' ⚠' : ''}</span></span>
                    </span>
                    <Bar value={g.finished} max={g.started} />
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="Nema odigranih igara" />}
        </section>

        <section className="flex flex-col gap-3">
          <SectionTitle>Novi korisnici ({days} dana): ostaju li</SectionTitle>
          {fn.registered ? (
            <ul className="card flex flex-col gap-3">
              {funnel.map((s) => (
                <li key={s.label} className="flex flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="font-semibold">{s.label}</span>
                    <span className="text-muted">{s.n} · {pct(s.n, fn.registered)} %</span>
                  </span>
                  <Bar value={s.n} max={fn.registered} />
                </li>
              ))}
            </ul>
          ) : <EmptyState title="Nema novih registracija" text="Kad kolege počnu dolaziti, ovdje vidiš koliko ih odigra prvu igru i vrati se." />}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <SectionTitle
          count={kpi.feedback_new || null}
          actions={kpi.feedback_new > 0 ? <form action={markFeedbackSeen.bind(null, null)}><button className="btn-ghost btn-xs">Označi sve pročitano</button></form> : undefined}
        >Dojmovi</SectionTitle>
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-semibold">Traka „Testna faza – Javi dojam” na vrhu početne</span>
            <span className="text-[13px] text-muted">{testPhase ? 'Uključena: svi je vide na početnom ekranu.' : 'Ugašena: dojam se i dalje može poslati iz Profila.'}</span>
          </span>
          <form action={toggleTestPhase.bind(null, !testPhase)}><button className={testPhase ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'}>{testPhase ? 'Ugasi' : 'Uključi'}</button></form>
        </div>
        {a.feedback.length ? (
          <ul className="flex flex-col gap-2.5">
            {a.feedback.map((f) => (
              <li key={f.id} className={`card flex flex-col gap-1.5 p-4 ${f.seen ? '' : 'border border-red/30'}`}>
                <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                  {f.rating && <span className="text-[15px]" title={`${f.rating}/5`}>{'★'.repeat(f.rating)}<span className="text-line-strong">{'★'.repeat(5 - f.rating)}</span></span>}
                  <span className="font-semibold text-text-soft">{f.who ?? 'nepoznat'}</span>
                  {f.team && <span>· {f.team}</span>}
                  <span>· {ago(f.at)}</span>
                  {f.path && <span>· s {f.path}</span>}
                  {!f.seen && <form action={markFeedbackSeen.bind(null, f.id)} className="ml-auto"><button className="btn-ghost btn-xs">Pročitano</button></form>}
                </span>
                {f.message && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-text">{f.message}</p>}
              </li>
            ))}
          </ul>
        ) : <EmptyState title="Još nema dojmova" text="Igrači ih šalju iz Profila (Javi dojam) ili s dna početnog ekrana." />}
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle count={a.teams.length}>Ekipe</SectionTitle>
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[520px] text-left text-[14px]">
            <thead className="text-[12px] uppercase tracking-[0.06em] text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3 font-semibold">Ekipa</th>
                <th className="px-4 py-3 text-right font-semibold">Članova</th>
                <th className="px-4 py-3 text-right font-semibold">Aktivnih 7 d</th>
                <th className="px-4 py-3 text-right font-semibold">Zadnja aktivnost</th>
                <th className="px-4 py-3 text-right font-semibold"><span className="sr-only">Demo</span></th>
              </tr>
            </thead>
            <tbody>
              {a.teams.map((t) => (
                <tr key={t.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-2.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold text-text">{t.name}
                      {t.demo && <Pill>demo</Pill>}{t.status === 'rejected' && <Pill tone="bad">odbijena</Pill>}
                    </span>
                    <span className="text-[12px] text-muted">od {new Date(t.created).toLocaleDateString('hr-HR')}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{t.members}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{t.active7}</td>
                  <td className="px-4 py-2.5 text-right text-muted">{ago(t.last)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <form action={setTeamDemo.bind(null, t.id, !t.demo)}><button className="text-[12px] text-muted underline hover:text-text">{t.demo ? 'nije demo' : 'označi demo'}</button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[13px] text-muted">Demo ekipe (unesene za izgled ljestvica, nitko se nikad nije prijavio) ne ulaze u brojke osim ako ih gore uključiš.</p>
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <SectionTitle>Uređaji ({days} dana)</SectionTitle>
          {dev.sessions ? (
            <ul className="card flex flex-col gap-3">
              {[
                { label: 'Iz instalirane aplikacije', n: dev.installed },
                { label: 'Na mobitelu', n: dev.mobile },
                { label: 'Bez prijave (registracija, pozivnica)', n: dev.guests },
              ].map((s) => (
                <li key={s.label} className="flex flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-3 text-[14px]"><span className="font-semibold">{s.label}</span><span className="text-muted">{pct(s.n, dev.sessions)} %</span></span>
                  <Bar value={s.n} max={dev.sessions} />
                </li>
              ))}
              <li className="text-[13px] text-muted">od {dev.sessions} otvaranja aplikacije</li>
            </ul>
          ) : <EmptyState title="Bilježenje je tek počelo" text="Prva otvaranja pojavit će se ovdje za koji sat." />}
        </section>

        <section className="flex flex-col gap-3">
          <SectionTitle>Najotvaranije stranice</SectionTitle>
          {a.pages.length ? (
            <ul className="card flex flex-col p-0">
              {a.pages.slice(0, 12).map((p) => (
                <li key={p.path} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-[14px] last:border-b-0">
                  <code className="truncate text-text-soft">{p.path}</code>
                  <span className="shrink-0 text-muted">{p.views}× · {osoba(p.users)}</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="Još nema podataka" />}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <SectionTitle count={a.errors.length || null}>Greške u pregledniku</SectionTitle>
        {a.errors.length ? (
          <ul className="flex flex-col gap-2.5">
            {a.errors.map((e, i) => (
              <li key={i} className="card flex flex-col gap-1 p-4">
                <code className="break-words text-[13px] text-red-text">{e.message ?? 'bez poruke'}</code>
                <span className="text-[12px] text-muted">{e.n}× · {osoba(e.users)} · {e.path ?? '—'} · {ago(e.last)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="card text-[15px] text-text-soft">✓ Nema grešaka.</p>}
      </section>
    </div>
  );
}
