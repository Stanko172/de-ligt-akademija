import { requireMember } from '@/lib/auth';
import { teamOverview } from '@/lib/data';

export const dynamic = 'force-dynamic';

export default async function Ekipa() {
  const { supabase } = await requireMember();
  const { members, blind, questionCount } = await teamOverview(supabase);

  return (
    <div className="stagger flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="h-display text-[28px]">Ekipa</h1>
        <p className="text-[15px] text-muted">Tko pokriva što. Nije rang lista.</p>
      </div>

      <section className="card flex flex-col gap-3">
        <span className="eyebrow">Slijepe točke</span>
        {blind.length ? (
          <>
            <p className="text-[15px] leading-relaxed text-text-soft">Teme u kojima još nitko nije barem solidan:</p>
            <ul className="flex flex-col gap-1.5">
              {blind.map((t) => (
                <li key={t} className="flex justify-between text-[15px]"><span className="font-semibold">{t}</span><span className="text-muted">{questionCount.get(t)} pitanja u bazi</span></li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-[15px] text-text-soft">Svaku temu netko pokriva. Bravo ekipa.</p>
        )}
      </section>

      <section className="flex flex-col">
        <h2 className="mb-1 text-[17px] font-semibold">Članovi</h2>
        <ul>
          {members.map((m) => {
            const strong = m.stats.filter((s) => s.level === 'Jak').map((s) => s.topic);
            const solid = m.stats.filter((s) => s.level === 'Solidno').map((s) => s.topic);
            return (
              <li key={m.id} className="flex flex-col gap-1 border-b border-line py-4">
                <span className="text-[16px] font-semibold">{m.display_name}</span>
                {strong.length > 0 && <span className="text-[14px] text-text-soft">Jak u: {strong.join(', ')}</span>}
                {solid.length > 0 && <span className="text-[14px] text-muted">Solidno: {solid.join(', ')}</span>}
                {!strong.length && !solid.length && <span className="text-[14px] text-muted">Tek se zagrijava</span>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
