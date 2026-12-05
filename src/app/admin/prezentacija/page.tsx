import Link from 'next/link';
import { hasAi } from '@/lib/ai';
import { Pager, pageParam } from '@/components/Pager';
import { requireAdmin } from '@/lib/auth';
import { UploadFlow } from './UploadFlow';

const STATUS = { uploaded: 'Poslano', extracting: 'U obradi', review: 'Pročitano', done: 'Pročitano', failed: 'Nije uspjelo' } as const;

const PER = 10;

export default async function Prezentacija({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const { data: uploads, count } = await supabase.from('uploads').select('id,quiz_date,venue,status,file_kind,created_at,reference_questions(count)', { count: 'exact' }).order('created_at', { ascending: false }).range(page * PER, page * PER + PER - 1);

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
          <div className="pt-3"><Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/prezentacija?str=${p}`} /></div>
        </section>
      )}
    </div>
  );
}
