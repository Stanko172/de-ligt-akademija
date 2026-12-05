import Link from 'next/link';
import { Chevron } from '@/components/Chevron';
import { signOut } from '@/app/prijava/actions';
import { requireMember } from '@/lib/auth';
import { myStreak, myTopicStats, weekRecap } from '@/lib/data';

export const dynamic = 'force-dynamic';

const LEVEL_COLOR: Record<string, string> = { Jak: 'text-ok', Solidno: 'text-text-soft', 'Za učenje': 'text-warn', 'Tek počinješ': 'text-muted' };

export default async function Profil() {
  const { supabase, profile } = await requireMember();
  const [stats, week, days] = await Promise.all([
    myTopicStats(supabase, profile.id),
    weekRecap(supabase, profile.id),
    myStreak(supabase, profile.id),
  ]);
  const sorted = [...stats].sort((a, b) => b.seen - a.seen);

  return (
    <div className="stagger flex flex-col gap-8">
      <header className="flex items-center gap-4">
        <span className="h-display flex h-14 w-14 items-center justify-center rounded-full bg-surface text-[22px] text-red-text">{profile.display_name.charAt(0)}</span>
        <div>
          <h1 className="h-display text-[26px]">{profile.display_name}</h1>
          <p className="text-[14px] text-muted">@{profile.username}{profile.role === 'admin' ? ' · admin' : ''}</p>
        </div>
      </header>

      <section className="card flex flex-col gap-4">
        <span className="eyebrow">Ovaj tjedan</span>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><div className="h-display text-[28px]">{week.answered}</div><div className="text-[13px] text-muted">odgovora</div></div>
          <div><div className="h-display text-[28px]">{week.days}</div><div className="text-[13px] text-muted">dana treninga</div></div>
          <div><div className="h-display text-[28px] text-ok">{week.correct}</div><div className="text-[13px] text-muted">točnih</div></div>
        </div>
        <p className="text-[14px] leading-relaxed text-text-soft">
          Naučeno: <strong className="text-text">{week.learnedTotal}</strong>{week.learnedThisWeek > 0 ? ` (+${week.learnedThisWeek} ovaj tjedan)` : ''} · na putu: <strong className="text-text">{week.onTheWay}</strong>{days > 1 ? ` · ${days} dana zaredom` : ''}
        </p>
        <p className="text-[13px] leading-relaxed text-muted">Pitanje je naučeno kad ga pogodiš tri puta zaredom: danas, za tjedan dana i za tri tjedna. Tako znaš da ti je ostalo u glavi.</p>
      </section>

      <section className="flex flex-col">
        <h2 className="text-[17px] font-semibold">Teme</h2>
        <p className="mb-2 text-[14px] text-muted">Postotak je koliko si temu savladao, ne koliko si pogodio.</p>
        <ul>
          {sorted.map((s) => (
            <li key={s.topic} className="flex min-h-[64px] flex-col justify-center gap-1 border-b border-line py-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-semibold">{s.topic}</span>
                <span className={`text-[14px] ${LEVEL_COLOR[s.level]}`}>{s.level}{s.seen >= 5 ? ` · ${Math.round(s.mastery * 100)} %` : ''}</span>
              </div>
              {s.seen > 0 && (
                <span className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                  <span className={`block h-full origin-left animate-fill rounded-full ${s.level === 'Jak' ? 'bg-ok' : s.level === 'Za učenje' ? 'bg-warn' : 'bg-text-soft'}`} style={{ width: `${Math.max(4, Math.round(s.mastery * 100))}%` }} />
                </span>
              )}
              {s.seen > 0 && s.next && (
                <span className="text-[13px] text-muted">
                  {s.level === 'Tek počinješ' ? `Viđeno ${s.seen} pitanja` : `Još ${s.next.correctNeeded} točnih do razine ${s.next.level}`}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col">
        {profile.role === 'admin' && (
          <Link href="/admin" className="row-link justify-between"><span className="text-[15px] font-semibold">Upravljanje</span><Chevron /></Link>
        )}
        <Link href="/lozinka" className="row-link justify-between"><span className="text-[15px] font-semibold">Promijeni lozinku</span><Chevron /></Link>
        <form action={signOut}>
          <button className="row-link w-full text-left text-[15px] font-semibold text-red-text">Odjava</button>
        </form>
      </section>
    </div>
  );
}
