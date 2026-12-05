import { TrainingFlow } from '@/components/TrainingFlow';
import { requireMember } from '@/lib/auth';
import { buildTraining } from '@/lib/data';
import { TOPICS } from '@/lib/topics';

// Prijava pitanja pokreće AI obradu u pozadini (after), pa funkcija smije trajati duže
export const maxDuration = 120;

export const dynamic = 'force-dynamic';

export default async function Vjezba({ searchParams }: { searchParams: Promise<{ mod?: string; tema?: string }> }) {
  const { mod, tema } = await searchParams;
  const { supabase, profile } = await requireMember();
  const topic = tema && (TOPICS as readonly string[]).includes(tema) ? tema : undefined;
  const extra = mod === 'jos';
  const { questions } = await buildTraining(supabase, profile, { extra, topic });
  const moreHref = topic ? `/vjezba?tema=${encodeURIComponent(topic)}` : '/vjezba?mod=jos';
  return <TrainingFlow key={`${mod}-${tema}-${questions.map((q) => q.id).join(',')}`} questions={questions} moreHref={moreHref} />;
}
