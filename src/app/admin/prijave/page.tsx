import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { FLAG_LABELS, type FlagReason } from '@/lib/flags';
import { ResolveButtons } from './ResolveButtons';

type Flag = { reason: FlagReason; note: string | null; created_at: string; profiles: { display_name: string } | null };
type Row = { id: number; prompt: string; answer: string; status: string; question_flags: Flag[] };

export default async function Prijave() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase
    .from('questions')
    .select('id,prompt,answer,status,question_flags!inner(reason,note,created_at,resolved_at,profiles(display_name))')
    .is('question_flags.resolved_at', null)
    .order('id', { ascending: false })
    .limit(100)
    .returns<Row[]>();

  const rows = (data ?? []).sort((a, b) => b.question_flags.length - a.question_flags.length);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="h-display text-[28px]">Prijave</h1>
        <p className="mt-1 text-[15px] text-muted">
          Pitanja koja je ekipa prijavila u treningu. Dvije prijave (ili jedna tvoja) maknu pitanje iz treninga dok ga ne pregledaš.
        </p>
      </div>
      {!rows.length && <p className="text-[15px] text-text-soft">Nema otvorenih prijava.</p>}
      <ul className="flex flex-col">
        {rows.map((q) => (
          <li key={q.id} className="flex flex-col gap-3 border-b border-line py-5">
            <div className="flex flex-col gap-1">
              <p className="line-clamp-4 whitespace-pre-line text-[15px]">{q.prompt}</p>
              <p className="text-[15px] font-semibold">{q.answer}</p>
              <p className="text-[13px] text-muted">
                {q.status === 'flagged' ? 'Maknuto iz treninga' : 'Još u treningu'} · <Link href={`/admin/pitanja/${q.id}?back=/admin/prijave`}>uredi #{q.id}</Link>
              </p>
            </div>
            <ul className="flex flex-col gap-1">
              {q.question_flags.map((f, idx) => (
                <li key={idx} className="text-[14px] text-text-soft">
                  <strong className="text-text">{FLAG_LABELS[f.reason]}</strong>
                  {f.note ? ` – „${f.note}”` : ''} <span className="text-muted">· {f.profiles?.display_name ?? ''}</span>
                </li>
              ))}
            </ul>
            <ResolveButtons id={q.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}
