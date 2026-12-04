import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { Override } from './Override';

const V = { correct: 'Točno', partial: 'Napola', wrong: 'Netočno' } as const;

export default async function Odluke() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from('ai_judgements')
    .select('id,question_id,expected,typed,verdict,reason,admin_override,created_at,profiles(display_name)')
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="h-display text-[28px]">AI odluke</h1>
        <p className="mt-1 text-[15px] text-muted">Ovdje vidiš kad je AI sudac odlučivao. Ako je pogriješio, ispravi: točan odgovor ulazi u varijante, a netočan izlazi.</p>
      </div>
      {!data?.length && <p className="text-[15px] text-text-soft">Još nema odluka.</p>}
      <ul className="flex flex-col">
        {(data ?? []).map((j) => (
          <li key={j.id} className="flex flex-col gap-2 border-b border-line py-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col gap-1">
              <span className="text-[15px]"><strong>„{j.typed}”</strong> <span className="text-muted">za</span> {j.expected}</span>
              <span className="text-[13px] text-muted">
                AI: {V[j.verdict as keyof typeof V]}{j.reason ? ` · ${j.reason}` : ''} · {(j.profiles as unknown as { display_name: string } | null)?.display_name ?? ''} ·{' '}
                <Link href={`/admin/pitanja/${j.question_id}`}>pitanje #{j.question_id}</Link>
              </span>
            </div>
            <Override id={j.id} current={j.admin_override} />
          </li>
        ))}
      </ul>
    </div>
  );
}
