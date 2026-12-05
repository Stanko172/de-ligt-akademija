import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { DeleteReference } from './DraftActions';

export default async function Materijal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: up } = await supabase.from('uploads').select('*').eq('id', Number(id)).maybeSingle();
  if (!up) notFound();
  const { data } = await supabase.from('reference_questions').select('id,prompt,answer,format,topics').eq('upload_id', up.id).order('id');
  const refs = data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/prezentacija" className="text-[14px] text-muted">← Materijal za AI</Link>
      <div>
        <h1 className="h-display text-[26px]">{up.venue || 'Kviz'}{up.quiz_date ? ` · ${up.quiz_date}` : ''}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {refs.length} pitanja izvučeno. Ne idu u trening: AI generator ih koristi kao primjere kakva pitanja kvizovi postavljaju. Makni ona koja su krivo pročitana.
        </p>
      </div>
      {up.status === 'failed' && <p className="card text-[15px] text-red-text">Dio prezentacije nije pročitan: {up.error}</p>}
      <ul className="flex flex-col">
        {refs.map((q) => (
          <li key={q.id} className="flex items-start justify-between gap-3 border-b border-line py-3">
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
