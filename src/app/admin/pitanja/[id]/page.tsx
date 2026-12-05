import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { QUESTION_FIELDS, type Question } from '@/lib/data';
import { QualityBadge } from '@/components/QualityBadge';
import { QuestionEditor } from '../../QuestionEditor';
import { PageHeader } from '../../_components/ui';

export default async function UrediPitanje({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ back?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const back = sp.back?.startsWith('/admin/') ? sp.back : '/admin/pitanja';
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('questions').select(QUESTION_FIELDS + ',quality').eq('id', Number(id)).maybeSingle<Question>();
  if (!data) notFound();
  const { count } = await supabase.from('reviews').select('user_id', { count: 'exact', head: true }).eq('question_id', data.id);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: back, label: back === '/admin/prijave' ? 'Prijave' : back.startsWith('/admin/generator') ? 'Pokretanje' : 'Baza pitanja' }}
        title={`Pitanje #${data.id}`}
        description={`Izvor: ${data.origin === 'upload' ? 'prezentacija' : data.origin === 'seed' ? 'probni set' : data.origin === 'generated' ? 'AI generator' : 'ručno'} · vidjelo ga ${count ?? 0} članova`}
      />
      {data.quality && <div className="card"><QualityBadge quality={data.quality} withNote /></div>}
      <div className="card"><QuestionEditor q={data} back={back} /></div>
    </div>
  );
}
