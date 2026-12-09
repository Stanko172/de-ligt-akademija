import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { CONTENT, CONTENT_GAMES, DIFF_LABEL } from '@/lib/game-content';
import { createAdminClient } from '@/lib/supabase/admin';
import { PageHeader, Pill, SectionTitle } from '../_components/ui';
import { pendingCalibration } from '@/lib/calibrate';
import { Calibrate } from './Calibrate';

export const dynamic = 'force-dynamic';

export default async function SadrzajIgara() {
  await requireAdmin();
  const admin = createAdminClient();
  const [{ data: items }, { count: tasks }, { count: plays }, pending] = await Promise.all([
    admin.from('game_items').select('game,status,difficulty').limit(20000),
    admin.from('game_tasks').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    admin.from('solo_runs').select('id', { count: 'exact', head: true }).gte('started_at', new Date(Date.now() - 7 * 86400000).toISOString()),
    pendingCalibration(),
  ]);
  const stat = (g: string) => {
    const rows = (items ?? []).filter((r) => r.game === g);
    const active = rows.filter((r) => r.status === 'active');
    return {
      active: active.length,
      draft: rows.filter((r) => r.status === 'draft').length,
      archived: rows.filter((r) => r.status === 'archived').length,
      diff: [1, 2, 3].map((d) => active.filter((r) => r.difficulty === d).length),
    };
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Sadržaj igara"
        description={<>Sve što igre koriste. Novi sadržaj dodaje Claude iz tvog chata izravno u bazu ili ga generira AI ovdje. Novo ide u <strong>skice</strong> dok ga ne objaviš. Igrano zadnjih 7 dana: {plays ?? 0} solo partija.</>}
      />
      <Calibrate pending={pending} />
      <section className="flex flex-col gap-3">
        <SectionTitle>Igre</SectionTitle>
        <ul className="grid gap-3 sm:grid-cols-2">
          {CONTENT_GAMES.map((g) => {
            const s = stat(g);
            const spec = CONTENT[g];
            const pct = Math.min(100, Math.round((s.active / spec.target) * 100));
            const low = s.active < spec.target / 3;
            return (
              <li key={g}>
                <Link href={`/admin/igre/${g}`} className="card flex h-full flex-col gap-3 p-4 transition-colors hover:bg-surface-2">
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[16px] font-semibold"><span aria-hidden className="text-[22px]">{spec.icon}</span>{spec.label}</span>
                    {s.draft > 0 ? <Pill tone="info">{s.draft} skica</Pill> : low ? <Pill tone="warn">malo sadržaja</Pill> : null}
                  </span>
                  <span className="flex items-baseline gap-1.5"><span className="h-display text-[28px] tabular-nums">{s.active}</span><span className="text-[13px] text-muted">objavljeno · cilj {spec.target}</span></span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-surface-2"><span className={`block h-full rounded-full ${low ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${pct}%` }} /></span>
                  {g !== 'visanize' && g !== 'bingo' && (
                    <span className="flex gap-3 text-[12px] text-muted">{[1, 2, 3].map((d) => <span key={d}>{DIFF_LABEL[d]} <strong className="tabular-nums text-text-soft">{s.diff[d - 1]}</strong></span>)}</span>
                  )}
                </Link>
              </li>
            );
          })}
          <li>
            <Link href="/admin/zadaci" className="card flex h-full flex-col gap-3 p-4 transition-colors hover:bg-surface-2">
              <span className="flex items-center gap-2 text-[16px] font-semibold"><span aria-hidden className="text-[22px]">⏱</span>60 sekundi – teme</span>
              <span className="flex items-baseline gap-1.5"><span className="h-display text-[28px] tabular-nums">{tasks ?? 0}</span><span className="text-[13px] text-muted">aktivnih tema</span></span>
              <span className="text-[12px] text-muted">Odgovore provjerava AI sudac i pamti ih.</span>
            </Link>
          </li>
        </ul>
      </section>
      <p className="text-[13px] text-muted">Penali, Preživljavanje, Karijera i Postava koriste bazu pitanja (izbornik „Baza pitanja”).</p>
    </div>
  );
}
