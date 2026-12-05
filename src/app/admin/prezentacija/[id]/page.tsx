import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { QUESTION_FIELDS, type Question } from '@/lib/data';
import { QualityBadge } from '@/components/QualityBadge';
import { QuestionEditor } from '../../QuestionEditor';
import { DiscardDraft, PublishAll } from './DraftActions';

export default async function Provjera({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: up } = await supabase.from('uploads').select('*').eq('id', Number(id)).maybeSingle();
  if (!up) notFound();
  const { data } = await supabase.from('questions').select(QUESTION_FIELDS + ',quality').eq('upload_id', up.id).order('id');
  const questions = (data ?? []) as unknown as Question[];
  const drafts = questions.filter((q) => q.status === 'draft');

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/prezentacija" className="text-[14px] text-muted">← Unesi odigrani kviz</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-[26px]">Provjera pitanja</h1>
          <p className="mt-1 text-[15px] text-muted">
            {up.venue || 'Kviz'}{up.quiz_date ? ` · ${up.quiz_date}` : ''} · {questions.length} pitanja, {drafts.length} čeka provjeru
          </p>
        </div>
        <PublishAll uploadId={up.id} count={drafts.length} />
      </div>
      {up.status === 'failed' && <p className="card text-[15px] text-red-text">Dio prezentacije nije pročitan: {up.error}</p>}
      <p className="text-[14px] leading-relaxed text-muted">
        Prođi pitanja, popravi odgovore i varijante, pa objavi. Što odbaciš, ne ide u bazu. Spremi pojedino pitanje samo ako si ga mijenjao.
      </p>
      <ul className="flex flex-col gap-4">
        {drafts.map((q, i) => (
          <li key={q.id} className="card flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-muted">#{i + 1} · {q.format}</span>
              <DiscardDraft id={q.id} />
            </div>
            <QualityBadge quality={q.quality} withNote />
            <QuestionEditor q={q} compact />
          </li>
        ))}
      </ul>
      {questions.length > drafts.length && (
        <p className="text-[14px] text-muted">{questions.length - drafts.length} pitanja iz ove prezentacije već je objavljeno. <Link href="/admin/pitanja">Baza pitanja →</Link></p>
      )}
    </div>
  );
}
