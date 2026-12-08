import Link from 'next/link';
import { PageHeader, SectionTitle } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { AI_GAMES_PER_DAY, aiGamesToday, myDuels } from '@/lib/duels';
import { createAdminClient } from '@/lib/supabase/admin';
import { teamMembers } from '@/lib/teams';
import { NewDuel } from './NewDuel';

export const dynamic = 'force-dynamic';

const KIND = { penali: 'Penali', sezdeset: '60 sekundi' } as const;

export default async function Igre() {
  const { profile } = await requireMember();
  const [duels, members, used] = await Promise.all([myDuels(profile.id), teamMembers(profile.team_id), aiGamesToday(profile.id)]);
  const others = members.filter((m) => m.id !== profile.id);
  const otherIds = [...new Set(duels.map((d) => d.other).filter(Boolean))] as string[];
  const { data: people } = otherIds.length ? await createAdminClient().from('profiles').select('id,display_name').in('id', otherIds) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const nm = (id: string | null) => (id ? name.get(id) ?? '?' : 'netko s linkom');

  const myTurn = duels.filter((d) => d.myTurn);
  const waiting = duels.filter((d) => !d.myTurn && d.status !== 'done' && d.status !== 'declined');
  const done = duels.filter((d) => d.status === 'done').slice(0, 12);

  // međusobni omjer
  const h2h = new Map<string, { w: number; l: number; d: number }>();
  for (const d of duels.filter((x) => x.status === 'done' && x.other)) {
    const r = h2h.get(d.other!) ?? { w: 0, l: 0, d: 0 };
    if (!d.winner) r.d++;
    else if (d.winner === profile.id) r.w++;
    else r.l++;
    h2h.set(d.other!, r);
  }
  const left = Math.max(0, AI_GAMES_PER_DAY - used);

  const Row = ({ d, cta }: { d: (typeof duels)[number]; cta?: string }) => (
    <li>
      <Link href={`/igre/${d.id}`} className="card card-link flex items-center gap-3 p-4 text-text">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[18px]">{d.kind === 'penali' ? '⚽' : '⏱'}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[15px] font-semibold">{KIND[d.kind]} · {nm(d.other)}</span>
          <span className="text-[13px] text-muted">
            {d.status === 'done'
              ? `${d.myScore ?? 0} : ${d.theirScore ?? 0} · ${!d.winner ? 'neriješeno' : d.winner === profile.id ? 'pobjeda' : 'poraz'}`
              : d.status === 'sudden'
                ? 'Neriješeno – raspucavanje!'
                : d.myDone
                  ? d.other ? `Ti: ${d.myScore} · čeka se ${nm(d.other)}` : `Ti: ${d.myScore} · pošalji link nekome`
                  : 'Još nisi igrao'}
          </span>
        </span>
        {cta && <span className="btn-primary btn-sm shrink-0">{cta}</span>}
        {d.status === 'done' && <span className={`text-[14px] font-bold ${!d.winner ? 'text-muted' : d.winner === profile.id ? 'text-ok' : 'text-red-text'}`}>{!d.winner ? 'N' : d.winner === profile.id ? 'P' : 'I'}</span>}
      </Link>
    </li>
  );

  return (
    <div className="stagger flex flex-col gap-8">
      <PageHeader title="Igre" description="Izazovi nekoga iz ekipe ili pošalji link bilo kome. Igraš kad stigneš, a rezultat se vidi kad oboje odigrate." />

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">⚽ Penali</span>
            <p className="text-[15px] leading-relaxed text-text-soft">Svatko puca 5 pitanja: točan odgovor je gol. Neriješeno ide na raspucavanje. Bez ograničenja.</p>
          </div>
          <NewDuel kind="penali" members={others} />
        </section>
        <section className="card flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">⏱ 60 sekundi</span>
            <p className="text-[15px] leading-relaxed text-text-soft">Isti zadatak za oboje (npr. „klubovi sa žutim u grbu”). Tko u 60 sekundi nabroji više točnih, pobjeđuje.</p>
            <p className="text-[12px] text-muted">Danas još {left} od {AI_GAMES_PER_DAY} igara.</p>
          </div>
          <NewDuel kind="sezdeset" members={others} disabled={left === 0 ? 'Za danas si potrošio igre „60 sekundi”. Nove sutra.' : undefined} />
        </section>
      </div>

      {myTurn.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle count={myTurn.length}>Na tebi je red</SectionTitle>
          <ul className="flex flex-col gap-2.5">{myTurn.map((d) => <Row key={d.id} d={d} cta="Igraj" />)}</ul>
        </section>
      )}

      {waiting.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle count={waiting.length}>Čeka se protivnik</SectionTitle>
          <ul className="flex flex-col gap-2.5">{waiting.map((d) => <Row key={d.id} d={d} />)}</ul>
        </section>
      )}

      {h2h.size > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Međusobni omjer</SectionTitle>
          <ul className="card flex flex-col p-0">
            {[...h2h.entries()].sort((a, b) => b[1].w + b[1].l + b[1].d - (a[1].w + a[1].l + a[1].d)).map(([id, r]) => (
              <li key={id} className="flex min-h-[50px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0">
                <span className="flex-1 text-[15px] font-semibold">{profile.display_name} – {nm(id)}</span>
                <span className="h-display text-[18px] tabular-nums">{r.w} : {r.l}</span>
                {r.d > 0 && <span className="text-[12px] text-muted">({r.d} neriješeno)</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section className="flex flex-col gap-3">
          <SectionTitle>Završeno</SectionTitle>
          <ul className="flex flex-col gap-2.5">{done.map((d) => <Row key={d.id} d={d} />)}</ul>
        </section>
      )}
    </div>
  );
}
