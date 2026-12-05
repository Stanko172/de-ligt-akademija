import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import type { RunView } from './actions';
import { GeneratorPanel } from './GeneratorPanel';

// Ručno pokretanje ide kroz server akciju ove stranice, pa joj treba isto vrijeme kao cronu
export const maxDuration = 300;

const STATUS = { running: 'U tijeku', done: 'Gotovo', failed: 'Nije uspjelo', cancelled: 'Zaustavljeno' } as const;

export default async function Generator() {
  const { supabase } = await requireAdmin();
  const [{ data: runs }, { count: drafts }, { count: refs }] = await Promise.all([
    supabase.from('generation_runs').select('*').order('started_at', { ascending: false }).limit(20),
    supabase.from('questions').select('id', { count: 'exact', head: true }).eq('origin', 'generated').eq('status', 'draft'),
    supabase.from('reference_questions').select('id', { count: 'exact', head: true }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="h-display text-[28px]">AI generator</h1>
        <p className="text-[15px] leading-relaxed text-muted">
          Svako jutro u 6:00 AI pretraži domaće i strane portale te Wikipediju i napiše nova pitanja po receptu koji smo složili kroz ocjenjivanje.
          Pitanja koja AI provjera ocijeni kao taman idu ravno u trening; ostala čekaju tebe u nacrtima.
          Kao primjer stila koristi {refs ?? 0} pitanja s odigranih kvizova i pitanja koja su ekipi bila taman.
        </p>
      </div>

      <GeneratorPanel initial={(runs?.[0] as RunView | undefined) ?? null} />

      {(drafts ?? 0) > 0 && (
        <Link href="/admin/pitanja?status=draft" className="card flex items-center justify-between text-text hover:bg-surface-2">
          <span className="text-[15px]"><strong>{drafts}</strong> generiranih pitanja čeka tvoj pregled</span>
          <span className="text-[14px] text-muted">Pregledaj →</span>
        </Link>
      )}

      <section className="flex flex-col">
        <h2 className="mb-1 text-[17px] font-semibold">Ranija pokretanja</h2>
        {(runs?.length ?? 0) < 2 && <p className="text-[15px] text-text-soft">Još nema ranijih pokretanja.</p>}
        {(runs ?? []).slice(1).map((r) => (
          <details key={r.id} className="border-b border-line py-3">
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-[15px]">
              <span>{new Date(r.started_at).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', dateStyle: 'medium', timeStyle: 'short' })} · {r.trigger === 'cron' ? 'automatski' : 'ručno'}</span>
              <span className="text-[14px] text-muted">{STATUS[r.status as keyof typeof STATUS]} · {r.added_active} u trening · {r.added_draft} u nacrte</span>
            </summary>
            {r.log && <pre className="mt-2 whitespace-pre-wrap text-[13px] text-text-soft">{r.log}</pre>}
          </details>
        ))}
      </section>
    </div>
  );
}
