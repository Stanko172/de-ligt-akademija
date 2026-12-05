import Link from 'next/link';
import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { FLAG_LABELS, type FlagReason } from '@/lib/flags';
import { AddRule, LearnNow, RejectRule } from './RuleControls';

// Učenje ide kroz AI, pa akcija smije trajati
export const maxDuration = 120;

const PER = 15;
const SOURCE = { flag: 'Prijava iz treninga', admin_ai: 'Tvoja uputa AI-ju', admin_edit: 'Tvoja ručna izmjena', admin_remove: 'Maknuto/izbrisano' } as const;

export default async function Pamcenje({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const [{ data: rules }, { data: feedback, count }, { count: pending }, { count: refs }] = await Promise.all([
    supabase.from('ai_rules').select('id,rule,created_at').eq('status', 'active').order('id'),
    supabase
      .from('ai_feedback')
      .select('id,created_at,source,reason,note,question_id,ai_action,processed_at,before,profiles(display_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * PER, page * PER + PER - 1),
    supabase.from('ai_feedback').select('id', { count: 'exact', head: true }).is('processed_at', null),
    supabase.from('reference_questions').select('id', { count: 'exact', head: true }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="h-display text-[28px]">AI pamćenje</h1>
        <p className="text-[15px] leading-relaxed text-muted">
          Sve što AI zna o vašem ukusu: osnovni recept iz ocjenjivanja u chatu, {refs ?? 0} pitanja s odigranih kvizova kao primjer stila, i pravila naučena iz svake prijave, tvoje upute AI-ju, ručne izmjene i maknutog pitanja.
          Generator prije svakog pokretanja nauči nova pravila; ona vrijede i za AI provjeru i AI uređivanje.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">Naučena pravila ({rules?.length ?? 0})</h2>
        <LearnNow pending={pending ?? 0} />
        {!rules?.length && <p className="text-[15px] text-text-soft">Još nema naučenih pravila. Nastaju iz prijava i izmjena.</p>}
        <ol className="flex flex-col">
          {(rules ?? []).map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 border-b border-line py-3">
              <span className="text-[15px] leading-relaxed">{r.rule}</span>
              <RejectRule id={r.id} />
            </li>
          ))}
        </ol>
        <AddRule />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">Povratne informacije</h2>
        {!feedback?.length && <p className="text-[15px] text-text-soft">Još ništa zabilježeno.</p>}
        <ul className="flex flex-col">
          {(feedback ?? []).map((f) => {
            const before = f.before as { prompt?: string; answer?: string } | null;
            return (
              <li key={f.id} className="flex flex-col gap-1 border-b border-line py-3">
                <span className="text-[13px] text-muted">
                  {new Date(f.created_at).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })} · {SOURCE[f.source as keyof typeof SOURCE]}
                  {(f.profiles as unknown as { display_name: string } | null)?.display_name ? ` · ${(f.profiles as unknown as { display_name: string }).display_name}` : ''}
                  {f.processed_at ? ' · naučeno' : ' · čeka učenje'}
                </span>
                <span className="text-[15px]">
                  {f.reason ? <strong>{FLAG_LABELS[f.reason as FlagReason] ?? f.reason}</strong> : null}
                  {f.reason && f.note ? ' – ' : ''}
                  {f.note ? `„${f.note}”` : ''}
                </span>
                {before?.prompt && <span className="line-clamp-2 text-[14px] text-text-soft">{before.prompt} → <strong>{before.answer}</strong></span>}
                {f.ai_action && <span className="text-[13px] text-muted">AI: {f.ai_action}</span>}
                {f.question_id && <Link href={`/admin/pitanja/${f.question_id}`} className="w-fit text-[13px]">pitanje #{f.question_id}</Link>}
              </li>
            );
          })}
        </ul>
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/pamcenje?str=${p}`} />
      </section>
    </div>
  );
}
