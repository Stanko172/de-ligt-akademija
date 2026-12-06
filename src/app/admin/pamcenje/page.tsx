import Link from 'next/link';
import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { FLAG_LABELS, type FlagReason } from '@/lib/flags';
import { MAX_RULES } from '@/lib/learning';
import { createAdminClient } from '@/lib/supabase/admin';
import { AddRule, LearnNow, RulesList } from './RuleControls';
import { Meter } from '@/components/ui';
import { EmptyState, PageHeader, Pill, SectionTitle } from '../_components/ui';

// Učenje ide kroz AI, pa akcija smije trajati
export const maxDuration = 120;

const PER = 15;

const SOURCE: Record<string, { label: string; tone: 'warn' | 'info' | 'bad' | 'neutral' | 'ok' }> = {
  flag: { label: 'Prijava iz treninga', tone: 'warn' },
  admin_ai: { label: 'Tvoja uputa AI-ju', tone: 'info' },
  admin_edit: { label: 'Tvoja ručna izmjena', tone: 'info' },
  admin_remove: { label: 'Maknuto / izbrisano', tone: 'bad' },
  ai_factcheck: { label: 'Generator · provjera činjenica', tone: 'neutral' },
  ai_editor: { label: 'Generator · AI urednik', tone: 'neutral' },
};

/** Filteri izvora: ekipa, ti (admin), generator. */
const FILTERS = [
  { key: '', label: 'Sve', sources: [] as string[] },
  { key: 'ekipa', label: 'Ekipa', sources: ['flag'] },
  { key: 'ti', label: 'Ti', sources: ['admin_ai', 'admin_edit', 'admin_remove'] },
  { key: 'generator', label: 'Generator', sources: ['ai_factcheck', 'ai_editor'] },
];

function ago(iso: string) {
  const min = Math.round((Date.now() - +new Date(iso)) / 60000);
  if (min < 1) return 'upravo';
  if (min < 60) return `prije ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `prije ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'jučer' : `prije ${d} dana`;
}

export default async function Pamcenje({ searchParams }: { searchParams: Promise<{ str?: string; izvor?: string }> }) {
  const sp = await searchParams;
  const page = pageParam(sp.str);
  const filter = FILTERS.find((f) => f.key === (sp.izvor ?? '')) ?? FILTERS[0];
  const { supabase } = await requireAdmin();

  let feedQuery = supabase
    .from('ai_feedback')
    .select('id,created_at,source,reason,note,question_id,ai_action,processed_at,before,profiles(display_name)', { count: 'exact' })
    .order('created_at', { ascending: false });
  if (filter.sources.length) feedQuery = feedQuery.in('source', filter.sources);

  const [{ data: rules }, { data: feedback, count }, { count: pending }, { count: refs }, { count: total }, { data: last }] = await Promise.all([
    supabase.from('ai_rules').select('id,rule,created_at').eq('status', 'active').order('id'),
    feedQuery.range(page * PER, page * PER + PER - 1),
    supabase.from('ai_feedback').select('id', { count: 'exact', head: true }).is('processed_at', null),
    supabase.from('reference_questions').select('id', { count: 'exact', head: true }),
    supabase.from('ai_feedback').select('id', { count: 'exact', head: true }),
    createAdminClient().from('app_settings').select('value').eq('key', 'last_learning').maybeSingle(),
  ]);
  const lastLearning = last?.value as { learned: number; summary: string; at: string } | undefined;
  const nRules = rules?.length ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="AI pamćenje"
        description="Pravila koja AI nauči iz prijava ekipe, tvojih uputa i izmjena te vlastitih grešaka generatora. Vrijede uz osnovni recept za generator, provjeru i AI uređivanje."
      />

      {/* ── učenje: status, zadnji sažetak, gumb */}
      <section className="card flex flex-col gap-4 border border-line md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-1 gap-3.5">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-red/15 text-[18px] text-red-text">✦</span>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[15px] font-semibold">
              {pending ? `${pending} ${pending === 1 ? 'nova povratna informacija čeka' : 'novih povratnih informacija čeka'} učenje` : 'Sve je naučeno'}
            </span>
            {lastLearning ? (
              <p className="text-[14px] leading-relaxed text-text-soft">
                <span className="text-muted">Zadnje učenje {ago(lastLearning.at)}{lastLearning.learned ? ` · ${lastLearning.learned} obrađeno` : ''}: </span>
                {lastLearning.summary}
              </p>
            ) : (
              <p className="text-[14px] text-muted">AI uči na početku svakog kruga generatora, ili kad klikneš „Nauči sad”.</p>
            )}
          </div>
        </div>
        <LearnNow pending={pending ?? 0} />
      </section>

      {/* ── brojke */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Naučena pravila</span>
          <span className="h-display text-[26px] leading-none tabular-nums">
            {nRules}
            <span className="text-[15px] text-muted"> / {MAX_RULES}</span>
          </span>
          <Meter value={nRules / MAX_RULES} tone={nRules >= MAX_RULES - 4 ? 'warn' : 'ok'} />
        </div>
        <div className="card flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Povratne informacije</span>
          <span className="h-display text-[26px] leading-none tabular-nums">{total ?? 0}</span>
          <span className="text-[12px] text-muted">{pending ? `${pending} čeka učenje` : 'sve obrađeno'}</span>
        </div>
        <div className="card flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Primjeri stila</span>
          <span className="h-display text-[26px] leading-none tabular-nums">{refs ?? 0}</span>
          <Link href="/admin/prezentacija" className="text-[12px] text-muted hover:text-text">pitanja s kvizova →</Link>
        </div>
        <div className="card flex flex-col gap-2">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-muted">Osnovni recept</span>
          <span className="text-[15px] font-semibold leading-snug">Iz ocjenjivanja u chatu</span>
          <span className="text-[12px] text-muted">formula, teme, formati</span>
        </div>
      </div>

      {/* ── pravila */}
      <section className="flex flex-col gap-3">
        <SectionTitle count={nRules}>Naučena pravila</SectionTitle>
        <AddRule />
        {!nRules ? (
          <EmptyState title="Još nema naučenih pravila" text="Nastaju iz prijava, tvojih uputa i izmjena te grešaka generatora." />
        ) : (
          <RulesList rules={rules!.map((r) => ({ id: r.id, rule: r.rule, created_at: r.created_at }))} />
        )}
        {nRules >= MAX_RULES - 4 && <p className="text-[13px] text-muted">Pravila je najviše {MAX_RULES}: kad se popune, AI spaja slična i izbacuje zastarjela.</p>}
      </section>

      {/* ── iz čega uči */}
      <section className="flex flex-col gap-3">
        <SectionTitle count={count ?? 0}>Iz čega uči</SectionTitle>
        <nav aria-label="Izvor" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key ? `/admin/pamcenje?izvor=${f.key}` : '/admin/pamcenje'}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${f.key === filter.key ? 'border-red-text bg-red/15 text-text' : 'border-line-strong text-text-soft hover:text-text'}`}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        {!feedback?.length ? (
          <EmptyState title="Ništa zabilježeno" text="Svaka prijava, uputa AI-ju, izmjena, maknuto pitanje ili greška generatora pojavit će se ovdje." />
        ) : (
          <ul className="card flex flex-col p-0">
            {feedback.map((f) => {
              const before = f.before as { prompt?: string; answer?: string } | null;
              const who = (f.profiles as unknown as { display_name: string } | null)?.display_name;
              const src = SOURCE[f.source] ?? { label: f.source, tone: 'neutral' as const };
              return (
                <li key={f.id} className="flex flex-col gap-2 border-b border-line px-5 py-4 last:border-b-0">
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                    <Pill tone={src.tone}>{src.label}</Pill>
                    <span>
                      {ago(f.created_at)}
                      {who ? ` · ${who}` : ''}
                    </span>
                    <span className={`ml-auto rounded-full px-2 py-0.5 font-semibold ${f.processed_at ? 'text-ok' : 'bg-warn/15 text-warn'}`}>{f.processed_at ? '✓ naučeno' : 'čeka učenje'}</span>
                  </div>
                  {(f.reason || f.note) && (
                    <p className="text-[15px] leading-snug">
                      {f.reason && FLAG_LABELS[f.reason as FlagReason] ? <strong>{FLAG_LABELS[f.reason as FlagReason]}</strong> : null}
                      {f.reason && FLAG_LABELS[f.reason as FlagReason] && f.note ? ' – ' : ''}
                      {f.note ? f.note : ''}
                    </p>
                  )}
                  {before?.prompt && (
                    <div className="rounded-[12px] bg-surface-2/60 px-3 py-2">
                      <p className="line-clamp-2 text-[13.5px] text-text-soft">
                        {f.question_id ? (
                          <Link href={`/admin/pitanja/${f.question_id}`} className="font-normal text-text-soft hover:text-text">
                            {before.prompt}
                          </Link>
                        ) : (
                          before.prompt
                        )}
                      </p>
                      {before.answer && <p className="mt-0.5 text-[13px] font-semibold">→ {before.answer}</p>}
                    </div>
                  )}
                  {f.ai_action && (
                    <p className="flex gap-1.5 text-[13px] text-muted">
                      <span aria-hidden>✦</span>
                      {f.ai_action}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/pamcenje?${filter.key ? `izvor=${filter.key}&` : ''}str=${p}`} />
      </section>
    </div>
  );
}
