import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { FLAG_LABELS, type FlagReason } from '@/lib/flags';
import { ReviewCard, type ReviewItem } from './ReviewCard';
import { PageHeader } from '../_components/ui';
import type { ProposalView } from '../_components/ProposalBox';

// AI radnje (preformulacija, ponovno slanje) idu kroz server akcije ove stranice
export const maxDuration = 120;

type Flag = { reason: FlagReason; note: string | null; resolved_at: string | null; reviewed_at: string | null; ai_action: { action: string; note: string; at: string } | null; profiles: { display_name: string } | null };
type Row = { id: number; prompt: string; answer: string; status: string; previous_version: { prompt: string; answer: string } | null; pending_edit: ProposalView | null; question_flags: Flag[] };

const PER = 10;
const FIELDS = 'id,prompt,answer,status,previous_version,pending_edit,question_flags!inner(reason,note,resolved_at,reviewed_at,ai_action,profiles(display_name))';

function toItem(q: Row): ReviewItem {
  const ai = q.question_flags.map((f) => f.ai_action).filter(Boolean).at(-1) ?? null;
  return {
    id: q.id,
    prompt: q.prompt,
    answer: q.answer,
    status: q.status,
    prev: q.previous_version ? { prompt: q.previous_version.prompt, answer: q.previous_version.answer } : null,
    ai,
    proposal: q.pending_edit,
    flags: q.question_flags.map((f) => ({ reason: FLAG_LABELS[f.reason] ?? f.reason, note: f.note, who: f.profiles?.display_name ?? '' })),
  };
}

export default async function Prijave({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const [{ data: open }, { data: done, count }] = await Promise.all([
    supabase.from('questions').select(FIELDS).is('question_flags.resolved_at', null).order('id', { ascending: false }).limit(50).returns<Row[]>(),
    supabase
      .from('questions')
      .select(FIELDS, { count: 'exact' })
      .not('question_flags.ai_action', 'is', null)
      .is('question_flags.reviewed_at', null)
      .order('id', { ascending: false })
      .range(page * PER, page * PER + PER - 1)
      .returns<Row[]>(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Prijave" description="Prijavljena pitanja čekaju tebe i dok ne odlučiš nisu u treningu. Popravi ih sam (Uredi), pošalji AI-ju, vrati u trening, arhiviraj ili izbriši." />

      {!!open?.length && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-warn">Čeka AI · {open.length}</h2>
          {open.map((q) => <ReviewCard key={`o${q.id}`} item={{ ...toItem(q), ai: null }} />)}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-muted">Za pregled · {count ?? 0}</h2>
        {!done?.length && (
          <div className="card flex flex-col items-center gap-1 py-10 text-center">
            <span className="text-[28px]" aria-hidden>✓</span>
            <p className="text-[15px] text-text-soft">Sve je pregledano.</p>
          </div>
        )}
        {(done ?? []).map((q) => <ReviewCard key={q.id} item={toItem(q)} />)}
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/prijave?str=${p}`} />
      </section>
    </div>
  );
}
