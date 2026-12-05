import Link from 'next/link';
import { LevelPill, Meter, PageHeader, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { activeFormatCounts, attemptsToday, DAILY_SIZE, myTopicStats } from '@/lib/data';
import { FORMAT_LABELS } from '@/lib/topics';

export const dynamic = 'force-dynamic';

export default async function Trening() {
  const { supabase, profile } = await requireMember();
  const [done, stats, formats] = await Promise.all([attemptsToday(supabase, profile.id), myTopicStats(supabase, profile.id), activeFormatCounts(supabase)]);
  const left = Math.max(0, DAILY_SIZE - done);
  const finished = left === 0;

  return (
    <div className="stagger flex flex-col gap-8">
      <PageHeader title="Trening" description="Dnevni trening bira pitanja za tebe. Ciljani trening uzima samo jednu temu ili jednu vrstu pitanja." />

      <section className={`card relative flex flex-col gap-4 overflow-hidden p-6 ${finished ? 'border border-ok/25' : ''}`}>
        {!finished && <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-red/15 blur-3xl" />}
        <span className={`eyebrow relative ${finished ? 'text-ok' : ''}`}>{finished ? '✓ Dnevni trening' : 'Dnevni trening'}</span>
        <h2 className="h-display relative text-[24px]">{finished ? 'Današnji je gotov' : `${left} pitanja · oko ${Math.ceil(left / 2)} min`}</h2>
        <p className="relative max-w-[520px] text-[15px] leading-relaxed text-muted">
          Pitanja kojima je došao rok, tvoje slabije teme i ono najnovije. Ono što znaš ne vrti se stalno.
        </p>
        {!finished && done > 0 && <Meter value={done / DAILY_SIZE} tone="red" />}
        <Link href={finished ? '/vjezba?mod=jos' : '/vjezba'} className={`relative sm:w-fit sm:min-w-[220px] ${finished ? 'btn-ghost' : 'btn-primary'}`}>{finished ? 'Još 10 pitanja' : done > 0 ? 'Nastavi' : 'Kreni'}</Link>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Ciljano po temi · 10 pitanja</SectionTitle>
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {stats.map((s) => (
            <li key={s.topic}>
              <Link href={`/vjezba?tema=${encodeURIComponent(s.topic)}`} className="card card-link flex h-full flex-col gap-3 p-4 text-text">
                <span className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold">{s.topic}</span>
                  <LevelPill level={s.level} />
                </span>
                {s.seen > 0 ? (
                  <Meter value={s.mastery} tone={s.level === 'Jak' ? 'ok' : s.level === 'Za učenje' ? 'warn' : 'neutral'} />
                ) : (
                  <span className="text-[12px] text-muted">Još nisi vježbao</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Ciljano po vrsti pitanja · 10 pitanja</SectionTitle>
        <ul className="flex flex-wrap gap-2">
          {Object.entries(FORMAT_LABELS)
            .filter(([f]) => (formats.get(f) ?? 0) > 0)
            .map(([f, label]) => (
              <li key={f}>
                <Link href={`/vjezba?format=${encodeURIComponent(f)}`} className="card card-link flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold text-text">
                  {label}
                  <span className="text-[12px] font-normal tabular-nums text-muted">{formats.get(f)}</span>
                </Link>
              </li>
            ))}
        </ul>
      </section>

      <p className="rounded-[16px] border border-dashed border-line-strong px-4 py-3 text-[14px] leading-relaxed text-muted">
        Stiže uskoro: simulacija kviza, preživljavanje, brza runda, duel i pitanje dana.
      </p>
    </div>
  );
}
