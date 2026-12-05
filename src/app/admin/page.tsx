import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { formatQuizDate, nextQuiz } from '@/lib/data';

export default async function Pregled() {
  const { supabase } = await requireAdmin();
  const [active, drafts, members, quiz, uploads, judgements, flags] = await Promise.all([
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    nextQuiz(supabase),
    supabase.from('uploads').select('id,venue,quiz_date,status').in('status', ['review', 'extracting']).order('created_at', { ascending: false }).limit(3),
    supabase.from('ai_judgements').select('id', { count: 'exact', head: true }).is('admin_override', null).gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()),
    supabase.from('question_flags').select('question_id', { count: 'exact', head: true }).is('resolved_at', null),
  ]);

  const stat = (n: number | null, label: string, href: string) => (
    <Link href={href} className="card flex flex-col gap-1 text-text hover:bg-surface-2">
      <span className="h-display text-[32px]">{n ?? 0}</span>
      <span className="text-[14px] text-muted">{label}</span>
    </Link>
  );

  return (
    <div className="flex flex-col gap-8">
      <h1 className="h-display text-[28px]">Pregled</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stat(active.count, 'aktivnih pitanja', '/admin/pitanja')}
        {stat(drafts.count, 'čeka provjeru', '/admin/pitanja?status=draft')}
        {stat(members.count, 'članova', '/admin/clanovi')}
        {stat(judgements.count, 'AI odluka ovaj tjedan', '/admin/odluke')}
        {stat(flags.count, 'otvorenih prijava', '/admin/prijave')}
      </div>

      <section className="card flex flex-col gap-3">
        <span className="eyebrow">Sljedeći kviz</span>
        {quiz ? (
          <>
            <h2 className="h-display text-[22px]">{formatQuizDate(quiz.starts_at).day} · {quiz.venue}</h2>
            <p className="text-[15px] text-text-soft">
              Dolazi {quiz.rsvps.filter((r) => r.status === 'dolazim').length} · možda {quiz.rsvps.filter((r) => r.status === 'mozda').length} · ne može {quiz.rsvps.filter((r) => r.status === 'ne').length}
            </p>
            <Link href="/admin/kviz" className="text-[15px] font-semibold">Odgovori ekipe →</Link>
          </>
        ) : (
          <>
            <p className="text-[15px] text-text-soft">Nije zakazan.</p>
            <Link href="/admin/kviz" className="btn-primary self-start">Zakaži kviz</Link>
          </>
        )}
      </section>

      {!!uploads.data?.length && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[17px] font-semibold">Prezentacije za provjeru</h2>
          {uploads.data.map((u) => (
            <Link key={u.id} href={`/admin/prezentacija/${u.id}`} className="row-link justify-between">
              <span>{u.venue ?? 'Kviz'} {u.quiz_date ?? ''}</span>
              <span className="text-[14px] text-muted">{u.status === 'review' ? 'Čeka provjeru' : 'U obradi'}</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
