import Link from 'next/link';
import { notFound } from 'next/navigation';
import { QualityBadge } from '@/components/QualityBadge';
import { requireAdmin } from '@/lib/auth';
import { QuestionActions } from '../../_components/QuestionActions';
import { LogDialog } from '../LogDialog';

// AI preformulacija ide kroz server akciju ove stranice
export const maxDuration = 120;

const STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: 'U treningu', cls: 'text-ok' },
  draft: { label: 'Nacrt', cls: 'text-warn' },
  flagged: { label: 'Prijavljeno', cls: 'text-warn' },
  archived: { label: 'Maknuto', cls: 'text-muted' },
};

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
      <Link href="/admin/generator" className="text-[14px] text-muted">← AI generator</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-[26px]">Pitanja iz pokretanja</h1>
          <p className="mt-1 text-[15px] text-muted">{when} · {rows.length} pitanja</p>
        </div>
        <LogDialog title={`Dnevnik · ${when}`} log={run.log} />
      </div>
      {!rows.length && <p className="text-[15px] text-text-soft">Ovo pokretanje nije dodalo pitanja (ili su izbrisana).</p>}
      <ul className="flex flex-col gap-4">
        {rows.map((q) => {
          const st = STATUS[q.status] ?? STATUS.archived;
          return (
            <li key={q.id} className="card flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className={`font-semibold ${st.cls}`}>{st.label}</span>
                <span className="text-muted">· {q.format} · #{q.id}</span>
              </div>
              <p className="whitespace-pre-line text-[16px] leading-snug">{q.prompt}</p>
              {q.options?.length ? <p className="text-[14px] text-text-soft">{q.options.join(' · ')}</p> : null}
              <p className="text-[16px] font-semibold text-red-text">{q.answer}</p>
              {q.explanation && <p className="text-[14px] text-text-soft">{q.explanation}</p>}
              {q.source_url && <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="w-fit text-[13px]">Izvor ↗</a>}
              <QualityBadge quality={q.quality} withNote={q.quality?.verdict !== 'ok'} />
              <QuestionActions id={q.id} status={q.status} hasPrevious={!!q.previous_version} back={`/admin/generator/${id}`} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
