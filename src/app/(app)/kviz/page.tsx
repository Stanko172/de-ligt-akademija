import { requireMember } from '@/lib/auth';
import { formatQuizDate, nextQuiz } from '@/lib/data';
import { RsvpForm } from './RsvpForm';

export const dynamic = 'force-dynamic';

const STATUS_TEXT = { dolazim: 'Dolazi', mozda: 'Možda', ne: 'Ne može' } as const;
const STATUS_COLOR = { dolazim: 'text-ok', mozda: 'text-warn', ne: 'text-muted' } as const;

export default async function Kviz() {
  const { supabase, profile } = await requireMember();
  const [quiz, { data: members }] = await Promise.all([
    nextQuiz(supabase),
    supabase.from('profiles').select('id,display_name').order('display_name'),
  ]);

  if (!quiz) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="h-display text-[28px]">Kviz</h1>
        <p className="text-[16px] leading-relaxed text-text-soft">Sljedeći kviz još nije zakazan. Kad ga admin doda, ovdje potvrđuješ dolazak.</p>
      </div>
    );
  }

  const { day, time } = formatQuizDate(quiz.starts_at);
  const mine = quiz.rsvps.find((r) => r.user_id === profile.id);
  const coming = quiz.rsvps.filter((r) => r.status === 'dolazim').length;

  return (
    <div className="stagger flex flex-col gap-7">
      <div className="flex flex-col gap-1.5">
        <span className="eyebrow">Sljedeći kviz</span>
        <h1 className="h-display text-[28px] leading-tight">{day}</h1>
        <p className="text-[16px] text-text-soft">{time} · {quiz.venue}</p>
        {quiz.note && <p className="mt-1 text-[15px] leading-relaxed text-muted">{quiz.note}</p>}
      </div>

      <section className="card flex flex-col gap-4">
        <h2 className="text-[17px] font-semibold">Dolaziš?</h2>
        <RsvpForm quizId={quiz.id} current={mine?.status} currentReason={mine?.reason} />
      </section>

      <section className="flex flex-col">
        <h2 className="mb-1 text-[17px] font-semibold">Ekipa · {coming} dolazi</h2>
        <ul>
          {(members ?? []).map((m) => {
            const r = quiz.rsvps.find((x) => x.user_id === m.id);
            return (
              <li key={m.id} className="flex min-h-[60px] items-center justify-between gap-3 border-b border-line">
                <span className="flex flex-col">
                  <span className="text-[15px] font-semibold">{m.display_name}</span>
                  {r?.reason && <span className="text-[13px] text-muted">{r.reason}</span>}
                </span>
                <span className={`text-[14px] ${r ? STATUS_COLOR[r.status] : 'text-muted'}`}>{r ? STATUS_TEXT[r.status] : 'Nije se javio'}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
