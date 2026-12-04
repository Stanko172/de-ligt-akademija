import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { QUESTION_FIELDS, type Question } from '@/lib/data';
import { QuestionEditor } from '../../QuestionEditor';

export default async function UrediPitanje({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('questions').select(QUESTION_FIELDS).eq('id', Number(id)).maybeSingle<Question>();
  if (!data) notFound();
  const { count } = await supabase.from('reviews').select('user_id', { count: 'exact', head: true }).eq('question_id', data.id);
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/pitanja" className="text-[14px] text-muted">← Baza pitanja</Link>
      <div>
        <h1 className="h-display text-[26px]">Pitanje #{data.id}</h1>
        <p className="mt-1 text-[14px] text-muted">Izvor: {data.origin === 'upload' ? 'prezentacija' : data.origin === 'seed' ? 'probni set' : data.origin === 'generated' ? 'AI' : 'ručno'} · vidjelo ga {count ?? 0} članova</p>
      </div>
      <QuestionEditor q={data} back="/admin/pitanja" />
    </div>
  );
}
