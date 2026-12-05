import Link from 'next/link';
import { hasAi } from '@/lib/ai';
import { requireAdmin } from '@/lib/auth';
import { UploadFlow } from './UploadFlow';

const STATUS = { uploaded: 'Poslano', extracting: 'U obradi', review: 'Pročitano', done: 'Pročitano', failed: 'Nije uspjelo' } as const;

export default async function Prezentacija() {
  const { supabase } = await requireAdmin();
  const { data: uploads } = await supabase.from('uploads').select('id,quiz_date,venue,status,file_kind,created_at,reference_questions(count)').order('created_at', { ascending: false }).limit(20);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="h-display text-[28px]">Materijal za AI</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          Učitaj prezentaciju s odigranog kviza. AI iz nje izvuče pitanja, ali ona ne idu u trening: služe AI generatoru kao primjer kakva pitanja kvizovi postavljaju, koje teme i kojim stilom.
        </p>
      </div>
      <UploadFlow hasAi={hasAi()} />

      {!!uploads?.length && (
        <section className="flex flex-col">
          <h2 className="mb-1 text-[17px] font-semibold">Prijašnje prezentacije</h2>
          {uploads.map((u) => (
            <Link key={u.id} href={`/admin/prezentacija/${u.id}`} className="row-link justify-between">
              <span className="text-[15px]">{u.venue || 'Kviz'}{u.quiz_date ? ` · ${u.quiz_date}` : ''} <span className="text-muted">({u.file_kind})</span></span>
              <span className="text-[14px] text-muted">{STATUS[u.status as keyof typeof STATUS]} · {(u.reference_questions as unknown as { count: number }[])[0]?.count ?? 0} pit.</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
