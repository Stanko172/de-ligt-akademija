import Link from 'next/link';
import { LevelPill, Meter, PageHeader, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { activeFormatCounts, attemptsToday, DAILY_SIZE, myTopicStats } from '@/lib/data';
import { FORMAT_LABELS } from '@/lib/topics';

export const dynamic = 'force-dynamic';

/** Mala oznaka za svaku vrstu pitanja. */
const FORMAT_ICON: Record<string, string> = {
  Otvoreno: '?',
  ABC: 'A',
  Karijera: '↗',
  Postava: '11',
  Slika: '◐',
  Tragovi: '1·2',
  Asocijacija: '4×4',
  Nabrajanje: '≡',
  'Damoklov mač': '⚔',
};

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
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {Object.entries(FORMAT_LABELS)
            .filter(([f]) => (formats.get(f) ?? 0) > 0)
            .map(([f, label]) => (
              <li key={f}>
                <Link href={`/vjezba?format=${encodeURIComponent(f)}`} className="card card-link flex h-full items-center gap-3 p-3.5 text-text">
                  <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-red/15 text-[16px] font-bold text-red-text">
                    {FORMAT_ICON[f] ?? '?'}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[14.5px] font-semibold leading-tight">{label.replace(/ \(.*\)$/, '')}</span>
                    <span className="text-[12px] text-muted">{formats.get(f)} pitanja</span>
                  </span>
                </Link>
              </li>
            ))}
        </ul>
      </section>

    </div>
  );
}
