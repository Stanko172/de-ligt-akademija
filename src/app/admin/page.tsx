import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { insights, type Analytics } from '@/lib/analytics-insights';
import { isTestPhase } from '@/lib/settings';
import { createAdminClient } from '@/lib/supabase/admin';
import { Activity, Devices, Errors, Feedback, Games, Kpis, Newcomers, Pages, Teams, Tips, Usage } from './_analytics/sections';
import { EmptyState, PageHeader, Pill, SectionTitle } from './_components/ui';

export const dynamic = 'force-dynamic';

const RUN = { running: ['U tijeku', 'warn'], done: ['Gotovo', 'ok'], failed: ['Nije uspjelo', 'bad'], cancelled: ['Zaustavljeno', 'neutral'] } as const;
const PERIODS = [7, 30, 90] as const;
const TABS = [
  { id: 'danas', label: 'Danas' },
  { id: 'koristenje', label: 'Korištenje' },
  { id: 'ekipe', label: 'Ekipe' },
  { id: 'dojmovi', label: 'Dojmovi' },
  { id: 'tehnika', label: 'Tehnika' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export default async function Pregled({ searchParams }: { searchParams: Promise<{ tab?: string; dana?: string; demo?: string }> }) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const tab: Tab = (TABS.find((t) => t.id === sp.tab)?.id ?? 'danas') as Tab;
  const days = PERIODS.includes(Number(sp.dana) as (typeof PERIODS)[number]) ? Number(sp.dana) : 30;
  const demo = sp.demo === '1';
  const href = (o: { tab?: Tab; dana?: number; demo?: boolean }) => {
    const q = new URLSearchParams();
    const t = o.tab ?? tab;
    if (t !== 'danas') q.set('tab', t);
    if ((o.dana ?? days) !== 30) q.set('dana', String(o.dana ?? days));
    if (o.demo ?? demo) q.set('demo', '1');
    const s = q.toString();
    return s ? `/admin?${s}` : '/admin';
  };

  const [{ data, error }, testPhase, active, drafts, toReview, lastRun, rules] = await Promise.all([
    createAdminClient().rpc('admin_analytics', { p_days: days, p_demo: demo }),
    isTestPhase(),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    supabase.from('question_flags').select('question_id', { count: 'exact', head: true }).not('ai_action', 'is', null).is('reviewed_at', null),
    supabase.from('generation_runs').select('id,status,started_at,added_active,added_draft').order('started_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('ai_rules').select('id', { count: 'exact', head: true }).eq('status', 'active'),
  ]);
  if (error || !data) return <EmptyState title="Pregled se nije učitao" text={error?.message} />;
  const a = data as Analytics;
  const unread = a.kpi.feedback_new;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Pregled" description="Što čeka tebe i kako ljudi koriste aplikaciju." />

      <div className="flex flex-col gap-3">
        <nav aria-label="Kartice pregleda" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={href({ tab: t.id })}
              aria-current={t.id === tab ? 'page' : undefined}
              className={`-mb-px flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-[15px] transition-colors ${t.id === tab ? 'border-red-text font-semibold text-text' : 'border-transparent text-muted hover:text-text'}`}
            >
              {t.label}
              {t.id === 'dojmovi' && unread > 0 && <span className="rounded-full bg-red px-1.5 text-[11px] font-bold leading-[18px] text-white">{unread}</span>}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Razdoblje" className="segmented w-fit">
            {PERIODS.map((p) => (
              <Link key={p} href={href({ dana: p })} role="tab" aria-selected={p === days} className="segment">{p} dana</Link>
            ))}
          </div>
          <Link href={href({ demo: !demo })} className="text-[13px] text-muted hover:text-text">
            {demo ? 'Demo ekipe uključene' : 'Demo ekipe isključene'} · <span className="underline">{demo ? 'isključi' : 'uključi'}</span>
          </Link>
        </div>
      </div>

      {tab === 'danas' && (() => {
        const todo = [
          { n: unread, label: unread === 1 ? 'novi dojam' : 'novih dojmova', text: 'Što testeri kažu o aplikaciji.', href: href({ tab: 'dojmovi' }) },
          { n: toReview.count ?? 0, label: 'prijava za pregled', text: 'Pogledaj što je AI napravio s prijavljenim pitanjima.', href: '/admin/prijave' },
          { n: drafts.count ?? 0, label: 'pitanja u nacrtima', text: 'AI ih nije pustio u trening – ti odluči.', href: '/admin/pitanja?status=draft' },
        ].filter((t) => t.n > 0);
        const run = lastRun.data;
        const runUi = run ? RUN[run.status as keyof typeof RUN] : null;
        return (
          <>
            <section className="flex flex-col gap-3">
              <SectionTitle>Čeka tebe</SectionTitle>
              {todo.length ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {todo.map((t) => (
                    <Link key={t.href} href={t.href} className="card card-link flex items-center gap-4 border border-red/30 text-text">
                      <span className="h-display text-[30px] leading-none text-red-text">{t.n}</span>
                      <span className="flex flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">{t.label}</span>
                        <span className="text-[13px] text-muted">{t.text}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="card text-[15px] text-text-soft">✓ Ništa ne čeka.</p>
              )}
            </section>
            <Kpis a={a} />
            <Tips tips={insights(a)} />
            <Activity a={a} />
            <section className="flex flex-col gap-3">
              <SectionTitle>Sadržaj i AI</SectionTitle>
              <div className="grid gap-3 md:grid-cols-3">
                <Link href="/admin/pitanja" className="card card-link flex flex-col gap-1 text-text">
                  <span className="text-[13px] text-muted">Pitanja u treningu</span>
                  <span className="h-display text-[30px] leading-tight">{active.count ?? 0}</span>
                </Link>
                <Link href="/admin/pamcenje" className="card card-link flex flex-col gap-1 text-text">
                  <span className="text-[13px] text-muted">Naučenih AI pravila</span>
                  <span className="h-display text-[30px] leading-tight">{rules.count ?? 0}</span>
                </Link>
                <Link href="/admin/generator" className="card card-link flex flex-col gap-1.5 text-text">
                  <span className="text-[13px] text-muted">AI generator</span>
                  {run && runUi ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <Pill tone={runUi[1]}>{runUi[0]}</Pill>
                      <span className="text-[13px] text-muted">{new Date(run.started_at).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    </span>
                  ) : <span className="text-[15px] text-text-soft">Još se nije pokrenuo.</span>}
                  {run?.status === 'done' && <span className="text-[13px] text-muted">{run.added_active} u trening, {run.added_draft} u nacrte</span>}
                </Link>
              </div>
            </section>
          </>
        );
      })()}

      {tab === 'koristenje' && (
        <>
          <Usage a={a} />
          <div className="grid gap-8 lg:grid-cols-2">
            <Games a={a} />
            <Newcomers a={a} />
          </div>
        </>
      )}

      {tab === 'ekipe' && <Teams a={a} />}

      {tab === 'dojmovi' && <Feedback a={a} testPhase={testPhase} />}

      {tab === 'tehnika' && (
        <>
          <Errors a={a} />
          <div className="grid gap-8 lg:grid-cols-2">
            <Devices a={a} />
            <Pages a={a} />
          </div>
          <p className="text-[13px] text-muted">Bilježe se samo otvorene stranice, početak sesije (instalirana aplikacija, mobitel) i greške u pregledniku – u našoj bazi, bez kolačića i vanjskih servisa. Brišu se nakon 180 dana.</p>
        </>
      )}
    </div>
  );
}
