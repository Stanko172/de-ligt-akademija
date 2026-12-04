import Link from 'next/link';
import { hasAi } from '@/lib/ai';
import { requireAdmin } from '@/lib/auth';
import { UploadFlow } from './UploadFlow';

const STATUS = { uploaded: 'Poslano', extracting: 'U obradi', review: 'Čeka provjeru', done: 'Objavljeno', failed: 'Nije uspjelo' } as const;

export default async function Prezentacija({ searchParams }: { searchParams: Promise<{ gotovo?: string }> }) {
  const { gotovo } = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: uploads } = await supabase.from('uploads').select('id,quiz_date,venue,status,file_kind,created_at,questions(count)').order('created_at', { ascending: false }).limit(20);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="h-display text-[28px]">Unesi odigrani kviz</h1>
        <ol className="mt-3 flex flex-wrap gap-2 text-[13px]">
          <li className="chip">1 · Prezentacija</li>
          <li className="chip text-muted">2 · Provjera pitanja</li>
          <li className="chip text-muted">3 · Gotovo</li>
        </ol>
      </div>
      {gotovo && <p className="card text-[15px] text-ok">Pitanja su objavljena i od sutra ulaze u trening ekipe.</p>}
      <UploadFlow hasAi={hasAi()} />

      {!!uploads?.length && (
        <section className="flex flex-col">
          <h2 className="mb-1 text-[17px] font-semibold">Prijašnje prezentacije</h2>
          {uploads.map((u) => (
            <Link key={u.id} href={`/admin/prezentacija/${u.id}`} className="row-link justify-between">
              <span className="text-[15px]">{u.venue || 'Kviz'}{u.quiz_date ? ` · ${u.quiz_date}` : ''} <span className="text-muted">({u.file_kind})</span></span>
              <span className="text-[14px] text-muted">{STATUS[u.status as keyof typeof STATUS]} · {(u.questions as unknown as { count: number }[])[0]?.count ?? 0} pit.</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
