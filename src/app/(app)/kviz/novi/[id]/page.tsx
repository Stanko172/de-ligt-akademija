import { notFound, redirect } from 'next/navigation';
import { PageHeader, Pill, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { getTeamQuiz, MAX_QUESTIONS } from '@/lib/team-quiz';
import { deleteQuestion, deleteQuiz, setVisibility } from '../../actions';
import { Publish } from './Publish';
import { QuestionForm } from './QuestionForm';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export default async function UrediKviz({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const { quiz, questions } = await getTeamQuiz(id);
  if (!quiz || quiz.created_by !== profile.id) notFound();
  if (quiz.status !== 'draft') redirect(`/kviz/ekipa/${id}`);

  return (
    <div className="flex flex-col gap-7">
      <PageHeader title={quiz.title} back={{ href: '/kviz', label: 'Kviz' }} description={`Nacrt · ${questions.length}/${MAX_QUESTIONS} pitanja. Ekipa ga vidi tek kad ga objaviš.`} />

      {questions.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle count={questions.length}>Pitanja</SectionTitle>
          <ol className="flex flex-col gap-2.5">
            {questions.map((q, i) => (
              <li key={q.id} className={`card flex gap-3 p-4 ${q.ai_note ? 'border border-warn/40' : ''}`}>
                <span className="w-6 shrink-0 text-[15px] font-bold text-muted">{i + 1}.</span>
                {q.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={q.image_url} alt="" className="h-16 w-16 shrink-0 rounded-[10px] bg-white object-contain" />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap gap-1.5"><Pill>{q.format}</Pill><Pill tone="info">{q.kind}</Pill></span>
                  <p className="text-[15px]">{q.prompt}</p>
                  <p className="text-[14px] font-semibold text-ok">{q.format === 'ABC' && q.options ? q.options[q.correct_option ?? 0] : q.answer}</p>
                  {q.ai_note && <p className="text-[13px] text-warn">AI: {q.ai_note}</p>}
                </div>
                <form action={deleteQuestion.bind(null, id, q.id)}><button className="btn-ghost btn-xs" aria-label={`Obriši pitanje ${i + 1}`}>Obriši</button></form>
              </li>
            ))}
          </ol>
        </section>
      )}

      {questions.length < MAX_QUESTIONS && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Novo pitanje</SectionTitle>
          <QuestionForm quizId={id} />
        </section>
      )}

      <section className="sticky bottom-[92px] z-10 -mx-2 flex flex-col gap-3 rounded-[20px] border border-line bg-bg/95 p-3 backdrop-blur md:bottom-4">
        <div className="flex items-center justify-between px-1 text-[13px] text-muted">
          <form action={setVisibility.bind(null, id, quiz.visibility === 'public' ? 'team' : 'public')}>
            <button className="rounded-full bg-surface px-3 py-1 font-semibold text-text-soft hover:text-text" title="Promijeni tko vidi kviz">{quiz.visibility === 'public' ? '🌍 Javno' : '👥 Samo ekipa'} ⇄</button>
          </form>
          <span>{questions.length} / {MAX_QUESTIONS} pitanja</span>
          <span>{questions.length >= 3 ? 'Spremno za objavu' : `Još ${3 - questions.length} do objave`}</span>
        </div>
        <Publish quizId={id} enough={questions.length >= 3} />
      </section>
      <form action={deleteQuiz.bind(null, id)}><button className="w-full text-center text-[13px] text-muted underline">Obriši nacrt</button></form>
    </div>
  );
}
