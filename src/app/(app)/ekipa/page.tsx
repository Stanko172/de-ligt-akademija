import { Avatar, PageHeader, Pill, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { teamOverview } from '@/lib/data';

export const dynamic = 'force-dynamic';

export default async function Ekipa() {
  const { supabase } = await requireMember();
  const { members, blind, questionCount } = await teamOverview(supabase);

  return (
    <div className="stagger flex flex-col gap-8">
      <PageHeader title="Ekipa" description="Tko pokriva što. Nije rang lista." />

      <section className={`card flex flex-col gap-3 ${blind.length ? 'border border-warn/25' : 'border border-ok/25'}`}>
        <span className={`eyebrow ${blind.length ? 'text-warn' : 'text-ok'}`}>{blind.length ? 'Slijepe točke' : '✓ Sve pokriveno'}</span>
        {blind.length ? (
          <>
            <p className="text-[15px] leading-relaxed text-text-soft">Teme u kojima još nitko nije barem solidan:</p>
            <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {blind.map((t) => (
                <li key={t} className="flex justify-between gap-3 text-[15px]"><span className="font-semibold">{t}</span><span className="text-[13px] text-muted">{questionCount.get(t)} pitanja</span></li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-[15px] text-text-soft">Svaku temu netko pokriva. Bravo ekipa.</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle count={members.length}>Članovi</SectionTitle>
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {members.map((m) => {
            const strong = m.stats.filter((s) => s.level === 'Jak').map((s) => s.topic);
            const solid = m.stats.filter((s) => s.level === 'Solidno').map((s) => s.topic);
            return (
              <li key={m.id} className="card flex flex-col gap-3 p-4">
                <span className="flex items-center gap-3">
                  <Avatar name={m.display_name} size={38} />
                  <span className="text-[16px] font-semibold">{m.display_name}</span>
                </span>
                {strong.length || solid.length ? (
                  <span className="flex flex-wrap gap-1.5">
                    {strong.map((t) => <Pill key={t} tone="ok">{t}</Pill>)}
                    {solid.map((t) => <Pill key={t} tone="info">{t}</Pill>)}
                  </span>
                ) : (
                  <span className="text-[13px] text-muted">Tek se zagrijava</span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-[12px] text-muted"><span className="text-ok">Zeleno</span> je jak, bijelo solidno.</p>
      </section>
    </div>
  );
}
