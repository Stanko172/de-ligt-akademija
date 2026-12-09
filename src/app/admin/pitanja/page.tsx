import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { Pager } from '@/components/Pager';
import { QualityBadge } from '@/components/QualityBadge';
import { TOPICS, FORMAT_LABELS } from '@/lib/topics';
import { EmptyState, PageHeader, SectionTitle } from '../_components/ui';
import { QuestionActions } from '../_components/QuestionActions';
import { FilterBar } from './FilterBar';
import { ProposalBox, type ProposalView } from '../_components/ProposalBox';

// AI izmjena (s pretragom weba i provjerom činjenica) ide kroz server akciju ove stranice
export const maxDuration = 300;

const AI = { '': 'Sve AI ocjene', problem: 'AI vidi problem', ok: 'AI: taman', none: 'Neocijenjeno' } as const;

const STATUS = { active: 'Aktivno', draft: 'Nacrt (čeka pregled)', prijedlog: 'AI prijedlozi izmjena', flagged: 'Prijavljeno', archived: 'Arhivirano' } as const;

export default async function Pitanja({ searchParams }: { searchParams: Promise<{ q?: string; tema?: string; format?: string; status?: string; str?: string; ai?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = Math.max(0, Number(sp.str ?? 0));
  let query = supabase.from('questions').select('id,prompt,answer,format,topics,status,difficulty,verified,quality,previous_version,pending_edit', { count: 'exact' }).order('id', { ascending: false }).range(page * 50, page * 50 + 49);
  if (sp.q) query = query.or(`prompt.ilike.%${sp.q.replace(/[%,()]/g, ' ')}%,answer.ilike.%${sp.q.replace(/[%,()]/g, ' ')}%`);
  if (sp.tema) query = query.contains('topics', [sp.tema]);
  if (sp.format) query = query.eq('format', sp.format);
  const st = sp.status && sp.status in STATUS ? sp.status : 'active';
  // AI prijedlozi: aktivna/prijavljena pitanja kojima AI predlaže izmjenu (čekaju odobrenje)
  query = st === 'prijedlog' ? query.not('pending_edit', 'is', null) : query.eq('status', st);
  if (sp.ai === 'ok') query = query.eq('quality->>verdict', 'ok');
  if (sp.ai === 'problem') query = query.not('quality', 'is', null).neq('quality->>verdict', 'ok');
  if (sp.ai === 'none') query = query.is('quality', null);
  const { data, count } = await query;
  const params = (p: Record<string, string | number | undefined>) =>
    '?' + new URLSearchParams(Object.entries({ q: sp.q, tema: sp.tema, format: sp.format, status: sp.status, ai: sp.ai, ...p }).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Baza pitanja"
        description="Pitanja koja ekipa vidi u treningu, nacrti koji čekaju tvoj pregled, AI prijedlozi izmjena i arhiva. Ništa od AI-ja ne ide u trening bez tebe."
        actions={<Link href="/admin/pitanja/novo" className="btn-primary btn-sm">+ Novo pitanje</Link>}
      />
      <FilterBar q={sp.q} tema={sp.tema} format={sp.format} status={sp.status} ai={sp.ai} topics={TOPICS} formats={FORMAT_LABELS} statuses={STATUS} aiOptions={AI} />
      <SectionTitle count={count ?? 0}>{STATUS[(sp.status && sp.status in STATUS ? sp.status : 'active') as keyof typeof STATUS]}</SectionTitle>
      {!data?.length ? (
        <EmptyState title="Nema pitanja" text="Ništa ne odgovara ovim filterima." />
      ) : (
        <ul className="card flex flex-col p-0">
          {data.map((q) => {
            const quality = q.quality as { verdict: string; note: string } | null;
            return (
              <li key={q.id} className="flex flex-col gap-1 border-b border-line pb-3 last:border-b-0">
                <Link href={`/admin/pitanja/${q.id}`} className="flex flex-col gap-2 px-5 pb-1 pt-4 text-text transition-colors hover:bg-surface-2/60">
                  <span className="line-clamp-2 text-[15px] leading-snug">{q.prompt}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                    <span className="font-semibold text-red-text">{q.answer.slice(0, 70)}</span>
                    <span className="text-muted">· {q.format} · {q.topics.join(', ')} · težina {q.difficulty}</span>
                  </span>
                  {quality && <QualityBadge quality={quality} withNote={quality.verdict !== 'ok'} />}
                </Link>
                {q.pending_edit && (
                  <div className="px-5 pb-1">
                    <ProposalBox id={q.id} p={q.pending_edit as ProposalView} />
                  </div>
                )}
                <div className="px-5">
                  <QuestionActions id={q.id} status={q.status} hasPrevious={!!q.previous_version} back={`/admin/pitanja${params({})}`} verdict={(q.quality as { verdict?: string } | null)?.verdict} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} total={count ?? 0} perPage={50} href={(p) => params({ str: p })} />
    </div>
  );
}
