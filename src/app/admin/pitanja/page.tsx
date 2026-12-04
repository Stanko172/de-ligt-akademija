import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { TOPICS } from '@/lib/topics';

const STATUS = { active: 'Aktivno', draft: 'Nacrt', archived: 'Arhivirano' } as const;

export default async function Pitanja({ searchParams }: { searchParams: Promise<{ q?: string; tema?: string; status?: string; str?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const page = Math.max(0, Number(sp.str ?? 0));
  let query = supabase.from('questions').select('id,prompt,answer,format,topics,status,difficulty,verified', { count: 'exact' }).order('id', { ascending: false }).range(page * 50, page * 50 + 49);
  if (sp.q) query = query.or(`prompt.ilike.%${sp.q.replace(/[%,()]/g, ' ')}%,answer.ilike.%${sp.q.replace(/[%,()]/g, ' ')}%`);
  if (sp.tema) query = query.contains('topics', [sp.tema]);
  query = query.eq('status', sp.status && sp.status in STATUS ? sp.status : 'active');
  const { data, count } = await query;
  const params = (p: Record<string, string | number | undefined>) =>
    '?' + new URLSearchParams(Object.entries({ q: sp.q, tema: sp.tema, status: sp.status, ...p }).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h-display text-[28px]">Baza pitanja</h1>
        <Link href="/admin/pitanja/novo" className="btn-primary btn-sm">Novo pitanje</Link>
      </div>
      <form className="flex flex-wrap gap-3">
        <input name="q" defaultValue={sp.q} placeholder="Traži pitanje ili odgovor" className="field max-w-xs" />
        <select name="tema" defaultValue={sp.tema ?? ''} className="field max-w-[220px]"><option value="">Sve teme</option>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select>
        <select name="status" defaultValue={sp.status ?? 'active'} className="field max-w-[160px]">{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn-ghost btn-sm min-h-[50px]">Filtriraj</button>
      </form>
      <p className="text-[14px] text-muted">{count ?? 0} pitanja</p>
      <ul className="flex flex-col">
        {(data ?? []).map((q) => (
          <li key={q.id}>
            <Link href={`/admin/pitanja/${q.id}`} className="flex flex-col gap-1 border-b border-line py-3 text-text hover:bg-surface">
              <span className="line-clamp-2 text-[15px]">{q.prompt}</span>
              <span className="text-[13px] text-muted">
                <span className="text-red-text">{q.answer.slice(0, 80)}</span> · {q.format} · {q.topics.join(', ')} · težina {q.difficulty}{q.verified ? ' · provjereno' : ''}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex gap-3">
        {page > 0 && <Link href={params({ str: page - 1 })} className="btn-ghost btn-sm">← Novija</Link>}
        {(count ?? 0) > (page + 1) * 50 && <Link href={params({ str: page + 1 })} className="btn-ghost btn-sm">Starija →</Link>}
      </div>
    </div>
  );
}
