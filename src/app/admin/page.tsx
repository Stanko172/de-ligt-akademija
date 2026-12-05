import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { formatQuizDate, nextQuiz } from '@/lib/data';
import { PageHeader, Pill, SectionTitle } from './_components/ui';

const RUN = { running: ['U tijeku', 'warn'], done: ['Gotovo', 'ok'], failed: ['Nije uspjelo', 'bad'], cancelled: ['Zaustavljeno', 'neutral'] } as const;

export default async function Pregled() {
  const { supabase } = await requireAdmin();
  const [active, drafts, members, quiz, toReview, lastRun, rules] = await Promise.all([
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    nextQuiz(supabase),
    supabase.from('question_flags').select('question_id', { count: 'exact', head: true }).not('ai_action', 'is', null).is('reviewed_at', null),
    supabase.from('generation_runs').select('id,status,started_at,added_active,added_draft').order('started_at', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('ai_rules').select('id', { count: 'exact', head: true }).eq('status', 'active'),
  ]);

  const todo = [
    { n: toReview.count ?? 0, label: 'prijava za pregled', text: 'Pogledaj što je AI napravio s prijavljenim pitanjima.', href: '/admin/prijave' },
    { n: drafts.count ?? 0, label: 'pitanja u nacrtima', text: 'AI ih nije pustio u trening – ti odluči.', href: '/admin/pitanja?status=draft' },
  ].filter((t) => t.n > 0);

  const run = lastRun.data;
  const runUi = run ? RUN[run.status as keyof typeof RUN] : null;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Pregled" description="Što se događa s pitanjima, AI-jem i ekipom." />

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
          <p className="card text-[15px] text-text-soft">✓ Ništa ne čeka. AI se brine o pitanjima.</p>
        )}
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <Link href="/admin/pitanja" className="card card-link flex flex-col gap-1 text-text">
          <span className="text-[13px] text-muted">Pitanja u treningu</span>
          <span className="h-display text-[34px] leading-tight">{active.count ?? 0}</span>
        </Link>
        <Link href="/admin/pamcenje" className="card card-link flex flex-col gap-1 text-text">
          <span className="text-[13px] text-muted">Naučenih AI pravila</span>
          <span className="h-display text-[34px] leading-tight">{rules.count ?? 0}</span>
        </Link>
        <Link href="/admin/clanovi" className="card card-link flex flex-col gap-1 text-text">
          <span className="text-[13px] text-muted">Članova</span>
          <span className="h-display text-[34px] leading-tight">{members.count ?? 0}</span>
        </Link>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="card flex flex-col gap-3">
          <span className="eyebrow">AI generator</span>
          {run && runUi ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={runUi[1]}>{runUi[0]}</Pill>
                <span className="text-[14px] text-muted">
                  {new Date(run.started_at).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {run.status === 'done' && <p className="text-[15px] text-text-soft">{run.added_active} pitanja u trening, {run.added_draft} u nacrte.</p>}
            </>
          ) : (
            <p className="text-[15px] text-text-soft">Još se nije pokrenuo.</p>
          )}
          <p className="text-[13px] text-muted">Automatski svakog ponedjeljka u 5:00.</p>
          <Link href="/admin/generator" className="mt-auto w-fit text-[14px] font-semibold">Otvori generator →</Link>
        </div>

        <div className="card flex flex-col gap-3">
          <span className="eyebrow">Sljedeći kviz</span>
          {quiz ? (
            <>
              <h2 className="h-display text-[20px]">{formatQuizDate(quiz.starts_at).day} · {quiz.venue}</h2>
              <div className="flex flex-wrap gap-2">
                <Pill tone="ok">Dolazi {quiz.rsvps.filter((r) => r.status === 'dolazim').length}</Pill>
                <Pill tone="warn">Možda {quiz.rsvps.filter((r) => r.status === 'mozda').length}</Pill>
                <Pill tone="neutral">Ne može {quiz.rsvps.filter((r) => r.status === 'ne').length}</Pill>
              </div>
              <Link href="/admin/kviz" className="mt-auto w-fit text-[14px] font-semibold">Odgovori ekipe →</Link>
            </>
          ) : (
            <>
              <p className="text-[15px] text-text-soft">Nije zakazan.</p>
              <Link href="/admin/kviz" className="btn-primary btn-sm mt-auto w-fit">Zakaži kviz</Link>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
