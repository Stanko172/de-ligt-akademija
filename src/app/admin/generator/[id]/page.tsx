import { notFound } from 'next/navigation';
import { QualityBadge } from '@/components/QualityBadge';
import { requireAdmin } from '@/lib/auth';
import { QuestionActions } from '../../_components/QuestionActions';
import { LogDialog } from '../LogDialog';
import { FactCheckButton } from './FactCheckButton';
import { EmptyState, PageHeader, Pill } from '../../_components/ui';

// AI preformulacija ide kroz server akciju ove stranice
export const maxDuration = 300;

const STATUS = {
  active: ['U treningu', 'ok'],
  draft: ['Nacrt', 'warn'],
  flagged: ['Prijavljeno', 'warn'],
  archived: ['Maknuto', 'neutral'],
} as const;

type Row = {
  id: number;
  prompt: string;
  answer: string;
  explanation: string | null;
  format: string;
  options: string[] | null;
  status: string;
  source_url: string | null;
  quality: { verdict: string; note: string } | null;
  previous_version: unknown;
};

export default async function RunQuestions({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { supabase } = await requireAdmin();
  const [{ data: run }, { data }] = await Promise.all([
    supabase.from('generation_runs').select('id,started_at,log,added_active,added_draft').eq('id', id).maybeSingle(),
    supabase.from('questions').select('id,prompt,answer,explanation,format,options,status,source_url,quality,previous_version').eq('generation_run_id', id).order('id'),
  ]);
  if (!run) notFound();
  const rows = (data ?? []) as Row[];
  const when = new Date(run.started_at).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: '/admin/generator', label: 'AI generator' }}
        title="Pitanja iz pokretanja"
        description={`${when} · ${rows.length} pitanja`}
        actions={<LogDialog title={`Dnevnik · ${when}`} log={run.log} />}
      />
      {rows.length > 0 && <FactCheckButton runId={id} />}
      {!rows.length && <EmptyState title="Nema pitanja" text="Ovo pokretanje nije dodalo pitanja ili su izbrisana." />}
      <ul className="flex flex-col gap-3">
        {rows.map((q) => {
          const st = STATUS[q.status as keyof typeof STATUS] ?? STATUS.archived;
          return (
            <li key={q.id} className="card flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Pill tone={st[1]}>{st[0]}</Pill>
                  <span className="text-[12px] text-muted">{q.format} · #{q.id}</span>
                </div>
                {q.source_url && <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="text-[13px]">Izvor ↗</a>}
              </div>
              <p className="whitespace-pre-line text-[16px] leading-snug">{q.prompt}</p>
              {q.options?.length ? <p className="text-[14px] text-text-soft">{q.options.join(' · ')}</p> : null}
              <p className="text-[16px] font-semibold text-red-text">{q.answer}</p>
              {q.explanation && <p className="text-[14px] leading-relaxed text-muted">{q.explanation}</p>}
              <QualityBadge quality={q.quality} withNote={q.quality?.verdict !== 'ok'} />
              <div className="border-t border-line pt-3">
                <QuestionActions id={q.id} status={q.status} hasPrevious={!!q.previous_version} back={`/admin/generator/${id}`} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
