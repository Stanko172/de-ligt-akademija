import Link from 'next/link';
import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import type { RunView } from './actions';
import { GeneratorPanel } from './GeneratorPanel';
import { LogDialog } from './LogDialog';

// Ručno pokretanje ide kroz server akciju ove stranice, pa joj treba isto vrijeme kao cronu
export const maxDuration = 300;

const STATUS = { running: 'U tijeku', done: 'Gotovo', failed: 'Nije uspjelo', cancelled: 'Zaustavljeno' } as const;
const PER = 10;

const when = (d: string) => new Date(d).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

export default async function Generator({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const [{ data: running }, { data: runs, count }, { count: drafts }, { count: refs }] = await Promise.all([
    supabase.from('generation_runs').select('*').eq('status', 'running').order('started_at', { ascending: false }).limit(1).maybeSingle<RunView>(),
    supabase.from('generation_runs').select('*', { count: 'exact' }).neq('status', 'running').order('started_at', { ascending: false }).range(page * PER, page * PER + PER - 1),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('origin', 'generated').eq('status', 'draft'),
    supabase.from('reference_questions').select('id', { count: 'exact', head: true }),
  ]);
  const rows = (runs ?? []) as RunView[];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="h-display text-[28px]">AI generator</h1>
        <p className="text-[15px] leading-relaxed text-muted">
          Svako jutro u 6:00 AI pretraži domaće i strane portale te Wikipediju i napiše nova pitanja po receptu. Pitanja ocijenjena kao taman idu ravno u trening, ostala čekaju u nacrtima.
          Kao primjer stila koristi {refs ?? 0} pitanja s odigranih kvizova i pitanja koja su ekipi bila taman.
        </p>
      </div>

      <GeneratorPanel initial={running ?? null} />

      {(drafts ?? 0) > 0 && (
        <Link href="/admin/pitanja?status=draft" className="card flex items-center justify-between text-text hover:bg-surface-2">
          <span className="text-[15px]"><strong>{drafts}</strong> generiranih pitanja čeka u nacrtima</span>
          <span className="text-[14px] text-muted">Svi nacrti →</span>
        </Link>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">Pokretanja</h2>
        {!rows.length ? (
          <p className="text-[15px] text-text-soft">Još nema završenih pokretanja.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[14px]">
              <thead className="text-[12px] uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-semibold">Vrijeme</th>
                  <th className="py-2 pr-3 font-semibold">Pokrenuto</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Rezultat</th>
                  <th className="py-2 font-semibold"><span className="sr-only">Radnje</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const total = r.added_active + r.added_draft;
                  return (
                    <tr key={r.id} className="border-b border-line align-middle">
                      <td className="py-3 pr-3 whitespace-nowrap">{when(r.started_at)}</td>
                      <td className="py-3 pr-3 text-text-soft">{r.trigger === 'cron' ? 'automatski' : 'ručno'}</td>
                      <td className={`py-3 pr-3 ${r.status === 'done' ? 'text-ok' : r.status === 'failed' ? 'text-red-text' : 'text-muted'}`}>{STATUS[r.status]}</td>
                      <td className="py-3 pr-3 text-text-soft">{total ? `${r.added_active} u trening · ${r.added_draft} u nacrte` : '–'}</td>
                      <td className="py-3">
                        <div className="flex justify-end gap-2">
                          <LogDialog title={`Dnevnik · ${when(r.started_at)}`} log={r.log} />
                          {total > 0 && <Link href={`/admin/generator/${r.id}`} className="btn-primary btn-sm">Pitanja ({total})</Link>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/generator?str=${p}`} />
      </section>
    </div>
  );
}
