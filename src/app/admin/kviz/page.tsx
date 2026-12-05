import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { formatQuizDate } from '@/lib/data';
import { DeleteQuiz } from './DeleteQuiz';
import { QuizForm } from './QuizForm';

const STATUS = { dolazim: 'Dolazi', mozda: 'Možda', ne: 'Ne može' } as const;

const PER = 5;

export default async function ZakaziKviz({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const [{ data: quizzes, count }, { data: members }] = await Promise.all([
    supabase.from('quizzes').select('id,starts_at,venue,note,rsvps(user_id,status,reason)', { count: 'exact' }).gte('starts_at', new Date(Date.now() - 86400000).toISOString()).order('starts_at').range(page * PER, page * PER + PER - 1),
    supabase.from('profiles').select('id,display_name').order('display_name'),
  ]);
  const { data: last } = await supabase.from('quizzes').select('venue').order('created_at', { ascending: false }).limit(1).maybeSingle();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="h-display text-[28px]">Zakaži kviz</h1>
        <p className="mt-1 text-[15px] text-muted">Ekipa ga odmah vidi na kartici Kviz i potvrđuje dolazak.</p>
      </div>
      <QuizForm defaultVenue={last?.venue} />

      {(quizzes ?? []).map((q) => {
        const { day, time } = formatQuizDate(q.starts_at);
        return (
          <section key={q.id} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="h-display text-[20px]">{day} · {time} · {q.venue}</h2>
              <DeleteQuiz id={q.id} />
            </div>
            <table className="w-full text-left text-[15px]">
              <thead><tr className="border-b border-line text-[13px] text-muted"><th className="py-2 font-semibold">Član</th><th className="py-2 font-semibold">Odgovor</th><th className="py-2 font-semibold">Razlog</th></tr></thead>
              <tbody>
                {(members ?? []).map((m) => {
                  const r = (q.rsvps as { user_id: string; status: keyof typeof STATUS; reason: string | null }[]).find((x) => x.user_id === m.id);
                  return (
                    <tr key={m.id} className="border-b border-line">
                      <td className="py-3 font-semibold">{m.display_name}</td>
                      <td className={`py-3 ${r?.status === 'dolazim' ? 'text-ok' : r?.status === 'mozda' ? 'text-warn' : 'text-muted'}`}>{r ? STATUS[r.status] : 'Nije se javio'}</td>
                      <td className="py-3 text-muted">{r?.reason ?? ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
      <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/kviz?str=${p}`} />
    </div>
  );
}
