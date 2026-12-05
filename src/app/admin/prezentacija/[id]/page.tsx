import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { DeleteReference } from './DraftActions';
import { PageHeader } from '../../_components/ui';

export default async function Materijal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: up } = await supabase.from('uploads').select('*').eq('id', Number(id)).maybeSingle();
  if (!up) notFound();
  const { data } = await supabase.from('reference_questions').select('id,prompt,answer,format,topics').eq('upload_id', up.id).order('id');
  const refs = data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: '/admin/prezentacija', label: 'Materijal za AI' }}
        title={`${up.venue || 'Kviz'}${up.quiz_date ? ` · ${up.quiz_date}` : ''}`}
        description={`${refs.length} pitanja izvučeno kao primjer stila. Makni ona koja su krivo pročitana.`}
      />
      {up.status === 'failed' && <p className="card text-[15px] text-red-text">Dio prezentacije nije pročitan: {up.error}</p>}
      <ul className="card flex flex-col p-0">
        {refs.map((q) => (
          <li key={q.id} className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5 last:border-b-0">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="whitespace-pre-line text-[15px]">{q.prompt}</p>
              <p className="text-[14px]"><span className="font-semibold text-red-text">{q.answer}</span> <span className="text-muted">· {q.format}{q.topics.length ? ` · ${q.topics.join(', ')}` : ''}</span></p>
            </div>
            <DeleteReference id={q.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}
