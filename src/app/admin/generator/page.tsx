import Link from 'next/link';
import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { resumeIfStalled, weeklyPlan } from '@/lib/generate';
import { headers } from 'next/headers';
import type { RunView } from './actions';
import { isAutoGenerate } from '@/lib/settings';
import { BadgeButton } from './BadgeButton';
import { AutoToggle } from './AutoToggle';
import { GeneratorPanel } from './GeneratorPanel';
import { LogDialog } from './LogDialog';
import { EmptyState, PageHeader, Pill, SectionTitle } from '../_components/ui';

// Ručno pokretanje ide kroz server akciju ove stranice, pa joj treba isto vrijeme kao cronu
export const maxDuration = 300;

const STATUS = { running: ['U tijeku', 'warn'], done: ['Gotovo', 'ok'], failed: ['Nije uspjelo', 'bad'], cancelled: ['Zaustavljeno', 'neutral'] } as const;
const PER = 10;

const when = (d: string) => new Date(d).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

export default async function Generator({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const [{ data: running }, { data: runs, count }, { count: drafts }, plan] = await Promise.all([
    supabase.from('generation_runs').select('*').eq('status', 'running').order('started_at', { ascending: false }).limit(1).maybeSingle<RunView>(),
    supabase.from('generation_runs').select('*', { count: 'exact' }).neq('status', 'running').order('started_at', { ascending: false }).range(page * PER, page * PER + PER - 1),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('origin', 'generated').eq('status', 'draft'),
    weeklyPlan(),
  ]);
  const { count: badges } = await supabase.from('questions').select('id', { count: 'exact', head: true }).eq('format', 'Slika').eq('status', 'draft').is('image_url', null);
  const rows = (runs ?? []) as RunView[];
  // zaglavljeni krug (Vercel izgubio poziv između koraka) nastavi se čim otvoriš stranicu
  if (running) {
    const h = await headers();
    try {
      await resumeIfStalled(running.id, `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`);
    } catch (e) {
      console.error('Nastavak generatora nije uspio', e);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="AI generator"
        description={<>Jednom tjedno AI napiše oko 50 pitanja, ravnomjerno po temama (više tamo gdje ih fali). Oko 14 nastaje istraživanjem na webu (vijesti, intervjui, priče o igračima), ostalo iz njegova znanja – uključujući karijere, postave i slike. Duplikati se izbacuju, jači model provjerava svaku činjenicu, a AI urednik na kraju preradi ili makne ono što nije taman. Drži se recepta i <Link href="/admin/pamcenje">naučenih pravila</Link>. Ručno možeš zadati svoju uputu, vrste pitanja i temu.</>}
      />

      <BadgeButton pending={badges ?? 0} />
      <AutoToggle initial={await isAutoGenerate()} />
      <GeneratorPanel initial={running ?? null} />

      <section className="flex flex-col gap-3">
        <SectionTitle count={plan.reduce((a, p) => a + p.n, 0)}>Plan sljedećeg tjednog kruga</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {plan.map((p) => (
            <span key={p.topic} className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-[13px]">
              {p.topic} <strong className="text-red-text">{p.n}</strong>
            </span>
          ))}
        </div>
        <p className="text-[12px] text-muted">Teme s manje pitanja u bazi dobiju više. Plan se računa iznova prije svakog kruga.</p>
      </section>

      {(drafts ?? 0) > 0 && (
        <Link href="/admin/pitanja?status=draft" className="card card-link flex items-center justify-between text-text">
          <span className="text-[15px]"><strong>{drafts}</strong> generiranih pitanja čeka u nacrtima</span>
          <span className="text-[14px] text-muted">Pregledaj →</span>
        </Link>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle count={count ?? 0}>Pokretanja</SectionTitle>
        {!rows.length ? (
          <EmptyState title="Još nema pokretanja" text="Klikni Generiraj sad ili pričekaj jutarnje automatsko pokretanje." />
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead className="text-[12px] uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 font-semibold">Vrijeme</th>
                  <th className="py-3 pr-3 font-semibold">Status</th>
                  <th className="py-3 pr-3 font-semibold">Rezultat</th>
                  <th className="px-5 py-3"><span className="sr-only">Radnje</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const total = r.added_active + r.added_draft;
                  const st = STATUS[r.status];
                  return (
                    <tr key={r.id} className="border-b border-line align-middle last:border-b-0">
                      <td className="whitespace-nowrap px-5 py-3">
                        <span className="block">{when(r.started_at)}</span>
                        <span className="text-[12px] text-muted">{r.trigger === 'cron' ? 'automatski' : 'ručno'}</span>
                      </td>
                      <td className="py-3 pr-3"><Pill tone={st[1]}>{st[0]}</Pill></td>
                      <td className="py-3 pr-3 text-text-soft">{total ? <><strong className="text-text">{r.added_active}</strong> u trening · {r.added_draft} u nacrte</> : <span className="text-muted">–</span>}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-2">
                          <LogDialog title={`Dnevnik · ${when(r.started_at)}`} log={r.log} />
                          {total > 0 && <Link href={`/admin/generator/${r.id}`} className="btn-ghost btn-xs">Pitanja ({total}) →</Link>}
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
