import Link from 'next/link';
import { Pager, pageParam } from '@/components/Pager';
import { QualityBadge } from '@/components/QualityBadge';
import { requireAdmin } from '@/lib/auth';
import { FLAG_LABELS, type FlagReason } from '@/lib/flags';
import { QuestionActions } from '../_components/QuestionActions';
import { ResolveButtons, SendToAi } from './ResolveButtons';

// AI obrada prijava ide kroz server akcije ove stranice
export const maxDuration = 120;

type Flag = { reason: FlagReason; note: string | null; created_at: string; resolved_at: string | null; ai_action: { action: string; note: string; at: string } | null; profiles: { display_name: string } | null };
type Row = { id: number; prompt: string; answer: string; status: string; quality: { verdict: string; note: string } | null; previous_version: unknown; question_flags: Flag[] };

const PER = 10;
const ACTION = { rewrite: 'AI je preformulirao', archive: 'AI je maknuo iz treninga', keep: 'AI je ostavio kako je' } as const;
const FIELDS = 'id,prompt,answer,status,quality,previous_version,question_flags!inner(reason,note,created_at,resolved_at,ai_action,profiles(display_name))';

function Flags({ flags }: { flags: Flag[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {flags.map((f, idx) => (
        <li key={idx} className="text-[14px] text-text-soft">
          <strong className="text-text">{FLAG_LABELS[f.reason]}</strong>
          {f.note ? ` – „${f.note}”` : ''} <span className="text-muted">· {f.profiles?.display_name ?? ''}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function Prijave({ searchParams }: { searchParams: Promise<{ str?: string }> }) {
  const page = pageParam((await searchParams).str);
  const { supabase } = await requireAdmin();
  const [{ data: open }, { data: done, count }] = await Promise.all([
    supabase.from('questions').select(FIELDS).is('question_flags.resolved_at', null).order('id', { ascending: false }).limit(50).returns<Row[]>(),
    supabase
      .from('questions')
      .select(FIELDS, { count: 'exact' })
      .not('question_flags.ai_action', 'is', null)
      .order('id', { ascending: false })
      .range(page * PER, page * PER + PER - 1)
      .returns<Row[]>(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="h-display text-[28px]">Prijave</h1>
        <p className="mt-1 text-[15px] text-muted">
          Kad netko u treningu prijavi pitanje, AI ga sam popravi, makne ili ostavi. Tvoja prijava ide AI-ju odmah, a prijave ekipe kad ih se skupe dvije. Ovdje vidiš što je AI napravio i možeš vratiti staru verziju.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">Čeka ({open?.length ?? 0})</h2>
        {!open?.length && <p className="text-[15px] text-text-soft">Ništa ne čeka.</p>}
        <ul className="flex flex-col">
          {(open ?? []).map((q) => (
            <li key={q.id} className="flex flex-col gap-3 border-b border-line py-5">
              <p className="line-clamp-4 whitespace-pre-line text-[15px]">{q.prompt}</p>
              <p className="text-[15px] font-semibold">{q.answer}</p>
              <p className="text-[13px] text-muted">{q.status === 'flagged' ? 'Maknuto iz treninga – AI još nije riješio (ili nije uspio)' : 'Još u treningu – čeka drugu prijavu'} · #{q.id}</p>
              <Flags flags={q.question_flags} />
              <div className="flex flex-wrap gap-2">
                <SendToAi id={q.id} />
                <ResolveButtons id={q.id} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[17px] font-semibold">AI je riješio</h2>
        {!done?.length && <p className="text-[15px] text-text-soft">Još ništa.</p>}
        <ul className="flex flex-col">
          {(done ?? []).map((q) => {
            const handled = q.question_flags.filter((f) => f.ai_action);
            const last = handled[handled.length - 1]?.ai_action;
            return (
              <li key={q.id} className="flex flex-col gap-3 border-b border-line py-5">
                {last && (
                  <p className="text-[14px]">
                    <strong className={last.action === 'rewrite' ? 'text-ok' : last.action === 'archive' ? 'text-red-text' : 'text-text'}>{ACTION[last.action as keyof typeof ACTION] ?? last.action}</strong>
                    <span className="text-text-soft"> – {last.note}</span>
                  </p>
                )}
                <p className="whitespace-pre-line text-[15px]">{q.prompt}</p>
                <p className="text-[15px] font-semibold">{q.answer}</p>
                <Flags flags={handled} />
                <QualityBadge quality={q.quality} withNote={q.quality?.verdict !== 'ok'} />
                <p className="text-[13px] text-muted">{q.status === 'active' ? 'U treningu' : q.status === 'archived' ? 'Maknuto' : q.status} · #{q.id} · <Link href={`/admin/pitanja/${q.id}?back=/admin/prijave`}>detalji</Link></p>
                <QuestionActions id={q.id} status={q.status} hasPrevious={!!q.previous_version} back="/admin/prijave" />
              </li>
            );
          })}
        </ul>
        <Pager page={page} total={count ?? 0} perPage={PER} href={(p) => `/admin/prijave?str=${p}`} />
      </section>
    </div>
  );
}
