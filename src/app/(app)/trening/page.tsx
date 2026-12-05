import Link from 'next/link';
import { requireMember } from '@/lib/auth';
import { attemptsToday, DAILY_SIZE, myTopicStats } from '@/lib/data';

export const dynamic = 'force-dynamic';

const LEVEL_COLOR: Record<string, string> = { Jak: 'text-ok', Solidno: 'text-text-soft', 'Za učenje': 'text-warn', 'Tek počinješ': 'text-muted' };

export default async function Trening() {
  const { supabase, profile } = await requireMember();
  const [done, stats] = await Promise.all([attemptsToday(supabase, profile.id), myTopicStats(supabase, profile.id)]);
  const left = Math.max(0, DAILY_SIZE - done);

  return (
    <div className="stagger flex flex-col gap-8">
      <h1 className="h-display text-[28px]">Trening</h1>

      <section className="card flex flex-col gap-4 p-6">
        <span className="eyebrow">Dnevni trening</span>
        <h2 className="h-display text-[24px]">{left > 0 ? `${left} pitanja · oko ${Math.ceil(left / 2)} min` : 'Današnji je gotov'}</h2>
        <p className="text-[15px] leading-relaxed text-muted">
          Pitanja kojima je došao rok, tvoje slabije teme i ono najnovije. Ono što znaš ne vrti se stalno.
        </p>
        <Link href={left > 0 ? '/vjezba' : '/vjezba?mod=jos'} className="btn-primary">{left > 0 ? 'Kreni' : 'Još 10 pitanja'}</Link>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-[17px] font-semibold">Ciljano po temi</h2>
        <p className="text-[14px] text-muted">10 pitanja samo iz jedne teme.</p>
        <ul className="mt-2 flex flex-col">
          {stats.map((s) => (
            <li key={s.topic}>
              <Link href={`/vjezba?tema=${encodeURIComponent(s.topic)}`} className="row-link justify-between">
                <span className="text-[15px] font-semibold">{s.topic}</span>
                <span className="flex items-center gap-3">
                  <span className={`text-[13px] ${LEVEL_COLOR[s.level]}`}>{s.level}</span>
                  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A6A6AE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-[14px] leading-relaxed text-muted">
        Stiže uskoro: simulacija kviza, preživljavanje, brza runda, duel i pitanje dana.
      </p>
    </div>
  );
}
