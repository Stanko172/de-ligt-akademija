import Link from 'next/link';
import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { FLAG_LABELS, type FlagReason } from '@/lib/flags';
import { AddRule, LearnNow, RejectRule } from './RuleControls';
import { EmptyState, PageHeader, Pill, SectionTitle } from '../_components/ui';

// Učenje ide kroz AI, pa akcija smije trajati
export const maxDuration = 120;

const PER = 15;
const SOURCE = { flag: 'Prijava iz treninga', admin_ai: 'Tvoja uputa AI-ju', admin_edit: 'Tvoja ručna izmjena', admin_remove: 'Maknuto/izbrisano' } as const;

export default async function Pamcenje({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const [{ data: rules }, { data: feedback, count }, { count: pending }, { count: refs }] = await Promise.all([
    supabase.from('ai_rules').select('id,rule,created_at').eq('status', 'active').order('id'),
    supabase
      .from('ai_feedback')
      .select('id,created_at,source,reason,note,question_id,ai_action,processed_at,before,profiles(display_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * PER, page * PER + PER - 1),
    supabase.from('ai_feedback').select('id', { count: 'exact', head: true }).is('processed_at', null),
    supabase.from('reference_questions').select('id', { count: 'exact', head: true }),
  ]);

  const tone = { flag: 'warn', admin_ai: 'info', admin_edit: 'info', admin_remove: 'bad' } as const;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="AI pamćenje"
        description="Pravila koja je AI naučio iz prijava, tvojih uputa, izmjena i maknutih pitanja. Vrijede uz osnovni recept za generator, AI provjeru i AI uređivanje."
        actions={<LearnNow pending={pending ?? 0} />}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card flex flex-col gap-0.5"><span className="text-[13px] text-muted">Osnovni recept</span><span className="text-[15px] font-semibold">Iz ocjenjivanja u chatu</span></div>
        <div className="card flex flex-col gap-0.5"><span className="text-[13px] text-muted">Primjeri stila</span><span className="text-[15px] font-semibold">{refs ?? 0} pitanja s kvizova</span></div>
        <div className="card flex flex-col gap-0.5"><span className="text-[13px] text-muted">Naučeno</span><span className="text-[15px] font-semibold">{rules?.length ?? 0} pravila</span></div>
      </div>

      <section className="flex flex-col gap-3">
        <SectionTitle count={rules?.length ?? 0}>Naučena pravila</SectionTitle>
        <div className="card p-0">
          {!rules?.length ? (
            <p className="px-5 py-6 text-[15px] text-text-soft">Još nema naučenih pravila. Nastaju iz prijava i izmjena.</p>
          ) : (
            <ol className="flex flex-col">
              {rules.map((r, i) => (
                <li key={r.id} className="group flex items-start gap-3 border-b border-line px-5 py-3.5 last:border-b-0">
                  <span className="mt-0.5 w-5 shrink-0 text-right text-[13px] font-semibold text-muted">{i + 1}</span>
                  <span className="flex-1 text-[15px] leading-relaxed">{r.rule}</span>
                  <RejectRule id={r.id} />
                </li>
              ))}
            </ol>
          )}
          <AddRule />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle count={count ?? 0}>Iz čega uči</SectionTitle>
        {!feedback?.length ? (
          <EmptyState title="Još ništa zabilježeno" text="Svaka prijava, uputa AI-ju, izmjena ili maknuto pitanje pojavit će se ovdje." />
        ) : (
          <ul className="card flex flex-col p-0">
            {feedback.map((f) => {
              const before = f.before as { prompt?: string; answer?: string } | null;
              const who = (f.profiles as unknown as { display_name: string } | null)?.display_name;
              return (
                <li key={f.id} className="flex flex-col gap-1.5 border-b border-line px-5 py-4 last:border-b-0">
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                    <Pill tone={tone[f.source as keyof typeof tone] ?? 'neutral'}>{SOURCE[f.source as keyof typeof SOURCE]}</Pill>
                    <span>{new Date(f.created_at).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}{who ? ` · ${who}` : ''}</span>
                    <span className="ml-auto">{f.processed_at ? '✓ naučeno' : 'čeka učenje'}</span>
                  </div>
                  {(f.reason || f.note) && (
                    <p className="text-[15px]">
                      {f.reason ? <strong>{FLAG_LABELS[f.reason as FlagReason] ?? f.reason}</strong> : null}
                      {f.reason && f.note ? ' – ' : ''}
                      {f.note ? `„${f.note}”` : ''}
                    </p>
                  )}
                  {before?.prompt && (
                    <p className="line-clamp-2 text-[14px] text-muted">
                      {f.question_id ? <Link href={`/admin/pitanja/${f.question_id}`} className="font-normal text-muted hover:text-text">{before.prompt}</Link> : before.prompt} → <strong className="text-text-soft">{before.answer}</strong>
                    </p>
                  )}
                  {f.ai_action && <p className="text-[13px] text-muted">AI: {f.ai_action}</p>}
                </li>
              );
            })}
          </ul>
        )}
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/pamcenje?str=${p}`} />
      </section>
    </div>
  );
}
