import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { restoreQuiz, setTeamStatus } from '../actions';
import { EmptyState, PageHeader, Pill, SectionTitle } from '../_components/ui';

export const dynamic = 'force-dynamic';

const STATUS = { pending: ['Čeka odobrenje', 'warn'], active: ['Aktivna', 'ok'], rejected: ['Odbijena', 'bad'] } as const;

export default async function Ekipe() {
  await requireAdmin();
  const admin = createAdminClient();
  const [{ data: teams }, { data: people }, { data: hiddenQuizzes }] = await Promise.all([
    admin.from('teams').select('id,name,status,created_at,created_by').order('created_at', { ascending: false }),
    admin.from('profiles').select('id,display_name,team_id'),
    admin.from('team_quizzes').select('id,title,hidden_reason,team_id').not('hidden_reason', 'is', null).eq('status', 'published'),
  ]);
  const count = new Map<number, number>();
  for (const p of people ?? []) if (p.team_id) count.set(p.team_id, (count.get(p.team_id) ?? 0) + 1);
  const name = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const pending = (teams ?? []).filter((t) => t.status === 'pending');
  const rest = (teams ?? []).filter((t) => t.status !== 'pending');

  const Row = ({ t }: { t: NonNullable<typeof teams>[number] }) => {
    const [label, tone] = STATUS[t.status as keyof typeof STATUS];
    return (
      <li className="card flex flex-wrap items-center gap-3 p-4">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[16px] font-semibold">{t.name}</span>
          <span className="text-[13px] text-muted">
            {count.get(t.id) ?? 0} članova{t.created_by ? ` · osnovao ${name.get(t.created_by) ?? '?'}` : ''} · {new Date(t.created_at).toLocaleDateString('hr-HR')}
          </span>
        </span>
        <Pill tone={tone}>{label}</Pill>
        {t.status !== 'active' && (
          <form action={setTeamStatus.bind(null, t.id, 'active')}><button className="btn-primary btn-xs">Odobri</button></form>
        )}
        {t.status === 'pending' && (
          <form action={setTeamStatus.bind(null, t.id, 'rejected')}><button className="btn-ghost btn-xs">Odbij</button></form>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Ekipe" description="Nove ekipe čekaju tvoje odobrenje. Dok ne odobriš, osnivač može igrati, ali link za poziv ne radi." />
      <section className="flex flex-col gap-3">
        <SectionTitle count={pending.length}>Čekaju odobrenje</SectionTitle>
        {pending.length ? <ul className="flex flex-col gap-2.5">{pending.map((t) => <Row key={t.id} t={t} />)}</ul> : <EmptyState title="Nema novih ekipa" />}
      </section>
      {(hiddenQuizzes ?? []).length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle count={hiddenQuizzes!.length}>Skriveni javni kvizovi</SectionTitle>
          <ul className="flex flex-col gap-2.5">
            {hiddenQuizzes!.map((z) => (
              <li key={z.id} className="card flex flex-wrap items-center gap-3 p-4">
                <span className="flex min-w-0 flex-1 flex-col"><a href={`/kviz/ekipa/${z.id}`} className="text-[15px] font-semibold text-text">{z.title}</a><span className="text-[13px] text-warn">{z.hidden_reason}</span></span>
                <form action={restoreQuiz.bind(null, z.id, false)}><button className="btn-ghost btn-xs">Vrati u javne</button></form>
                <form action={restoreQuiz.bind(null, z.id, true)}><button className="btn-ghost btn-xs text-red-text">Arhiviraj</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle count={rest.length}>Sve ekipe</SectionTitle>
        <ul className="flex flex-col gap-2.5">{rest.map((t) => <Row key={t.id} t={t} />)}</ul>
      </section>
    </div>
  );
}
