import { requireMember } from '@/lib/auth';
import { formatQuizDate, nextQuiz } from '@/lib/data';
import { Avatar, EmptyState, PageHeader, Pill, SectionTitle } from '@/components/ui';
import { RsvpForm } from './RsvpForm';

export const dynamic = 'force-dynamic';

const STATUS_TEXT = { dolazim: 'Dolazi', mozda: 'Možda', ne: 'Ne može' } as const;
const STATUS_TONE = { dolazim: 'ok', mozda: 'warn', ne: 'neutral' } as const;

export default async function Kviz() {
  const { supabase, profile } = await requireMember();
  const [quiz, { data: members }] = await Promise.all([
    nextQuiz(supabase),
    supabase.from('profiles').select('id,display_name').order('display_name'),
  ]);

  if (!quiz) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title="Kviz" />
        <EmptyState title="Sljedeći kviz još nije zakazan" text="Kad ga admin doda, ovdje potvrđuješ dolazak i vidiš tko dolazi." />
      </div>
    );
  }

  const { day, time } = formatQuizDate(quiz.starts_at);
  const mine = quiz.rsvps.find((r) => r.user_id === profile.id);
  const coming = quiz.rsvps.filter((r) => r.status === 'dolazim').length;

  return (
    <div className="stagger flex flex-col gap-8">
      <section className="card relative flex flex-col gap-2 overflow-hidden p-6">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-red/15 blur-3xl" />
        <span className="eyebrow relative">Sljedeći kviz</span>
        <h1 className="h-display relative text-[30px] leading-tight">{day}</h1>
        <p className="relative text-[16px] text-text-soft">{time} · {quiz.venue}</p>
        {quiz.note && <p className="relative mt-1 text-[15px] leading-relaxed text-muted">{quiz.note}</p>}
      </section>

      <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
        <section className="flex flex-col gap-3">
          <SectionTitle>Dolaziš?</SectionTitle>
          <div className="card"><RsvpForm quizId={quiz.id} current={mine?.status} currentReason={mine?.reason} /></div>
        </section>

        <section className="flex flex-col gap-3">
          <SectionTitle count={coming}>Ekipa dolazi</SectionTitle>
          <ul className="card flex flex-col p-0">
            {(members ?? []).map((m) => {
              const r = quiz.rsvps.find((x) => x.user_id === m.id);
              return (
                <li key={m.id} className="flex min-h-[60px] items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                  <Avatar name={m.display_name} size={34} />
                  <span className="flex flex-1 flex-col">
                    <span className="text-[15px] font-semibold">{m.display_name}</span>
                    {r?.reason && <span className="text-[13px] text-muted">{r.reason}</span>}
                  </span>
                  <Pill tone={r ? STATUS_TONE[r.status] : 'neutral'}>{r ? STATUS_TEXT[r.status] : 'Nije se javio'}</Pill>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
