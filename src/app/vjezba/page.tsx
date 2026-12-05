import { TrainingFlow } from '@/components/TrainingFlow';
import { requireMember } from '@/lib/auth';
import { buildTraining, QUESTION_FIELDS, type Question } from '@/lib/data';
import { createAdminClient } from '@/lib/supabase/admin';
import { FORMATS, TOPICS } from '@/lib/topics';

// Prijava pitanja pokreće AI obradu u pozadini (after), pa funkcija smije trajati duže
export const maxDuration = 120;

export const dynamic = 'force-dynamic';

export default async function Vjezba({ searchParams }: { searchParams: Promise<{ mod?: string; tema?: string; format?: string; pitanje?: string }> }) {
  const { mod, tema, format: fmt, pitanje } = await searchParams;
  const { supabase, profile } = await requireMember();
  // admin: isprobaj jedno pitanje (i nacrt) točno kako ga ekipa vidi u treningu
  if (pitanje && profile.role === 'admin') {
    const { data } = await createAdminClient().from('questions').select(QUESTION_FIELDS).eq('id', Number(pitanje)).single();
    if (data) return <TrainingFlow key={`p-${pitanje}`} questions={[data as unknown as Question]} moreHref="/admin/pitanja" />;
  }
  const topic = tema && (TOPICS as readonly string[]).includes(tema) ? tema : undefined;
  const format = fmt && (FORMATS as readonly string[]).includes(fmt) ? fmt : undefined;
  const extra = mod === 'jos';
  const { questions } = await buildTraining(supabase, profile, { extra, topic, format });
  const moreHref = topic ? `/vjezba?tema=${encodeURIComponent(topic)}` : format ? `/vjezba?format=${encodeURIComponent(format)}` : '/vjezba?mod=jos';
  return <TrainingFlow key={`${mod}-${tema}-${format}-${questions.map((q) => q.id).join(',')}`} questions={questions} moreHref={moreHref} />;
}
