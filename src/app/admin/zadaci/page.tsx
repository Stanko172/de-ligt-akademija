import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { setTaskStatus } from '../actions';
import { PageHeader, Pill, SectionTitle } from '../_components/ui';
import { AddTask, GenerateTasks } from './Forms';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export default async function Zadaci() {
  await requireAdmin();
  const admin = createAdminClient();
  const [{ data: tasks }, { data: duels }, { data: answers }] = await Promise.all([
    admin.from('game_tasks').select('*').order('status').order('id', { ascending: false }),
    admin.from('duels').select('task_id').eq('kind', 'sezdeset'),
    admin.from('task_answers').select('task_id,verdict'),
  ]);
  const plays = new Map<number, number>();
  for (const d of duels ?? []) if (d.task_id) plays.set(d.task_id, (plays.get(d.task_id) ?? 0) + 1);
  const known = new Map<number, { ok: number; bad: number }>();
  for (const a of answers ?? []) {
    const k = known.get(a.task_id) ?? { ok: 0, bad: 0 };
    if (a.verdict === 'correct') k.ok++;
    else k.bad++;
    known.set(a.task_id, k);
  }
  const active = (tasks ?? []).filter((t) => t.status === 'active').length;
  const drafts = (tasks ?? []).filter((t) => t.status === 'draft');
  const rest = (tasks ?? []).filter((t) => t.status !== 'draft');

  return (
    <div className="flex flex-col gap-8">
      <PageHeader back={{ href: "/admin/igre", label: "Sadržaj igara" }} title="Zadaci za 60 sekundi" description="Igrač u 60 sekundi nabraja pojmove. AI provjerava odgovore jednim pozivom po igri i pamti ih, pa svaki zadatak s vremenom postaje besplatan." actions={<GenerateTasks />} />
      <section className="flex flex-col gap-3">
        <SectionTitle>Novi zadatak</SectionTitle>
        <AddTask />
      </section>
      {drafts.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle count={drafts.length}>AI prijedlozi – čekaju pregled</SectionTitle>
          <ul className="flex flex-col gap-2">
            {drafts.map((t) => (
              <li key={t.id} className="card flex flex-wrap items-center gap-3 p-4">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-semibold">{t.prompt}</span>
                  <span className="text-[13px] text-muted">{t.example ?? ''} · težina {t.difficulty}</span>
                </span>
                <form action={setTaskStatus.bind(null, t.id, 'active')}><button className="btn-primary btn-xs">Objavi</button></form>
                <form action={setTaskStatus.bind(null, t.id, 'archived')}><button className="btn-ghost btn-xs">Odbaci</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <SectionTitle count={active}>Aktivni</SectionTitle>
        <ul className="flex flex-col gap-2">
          {rest.map((t) => (
            <li key={t.id} className={`card flex flex-wrap items-center gap-3 p-4 ${t.status === 'archived' ? 'opacity-55' : ''}`}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-semibold">{t.prompt}</span>
                <span className="text-[13px] text-muted">{t.example ?? ''} · težina {t.difficulty} · igrano {plays.get(t.id) ?? 0}× · zapamćeno {known.get(t.id)?.ok ?? 0} točnih / {known.get(t.id)?.bad ?? 0} krivih</span>
              </span>
              {t.status === 'archived' && <Pill>Arhivirano</Pill>}
              <form action={setTaskStatus.bind(null, t.id, t.status === 'active' ? 'archived' : 'active')}>
                <button className="btn-ghost btn-xs">{t.status === 'active' ? 'Arhiviraj' : 'Vrati'}</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
