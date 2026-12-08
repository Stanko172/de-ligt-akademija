import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShareButton } from '@/components/ShareButton';
import { Avatar, PageHeader } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { duelPlays, getDuel, SUDDEN } from '@/lib/duels';
import { createAdminClient } from '@/lib/supabase/admin';
import { siteUrl } from '@/lib/teams';
import { rematch } from '../actions';

export const dynamic = 'force-dynamic';

export default async function Duel({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ greska?: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const { greska } = await searchParams;
  const d = await getDuel(id);
  if (!d || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  const plays = await duelPlays(id);
  const ids = [d.challenger, d.opponent].filter(Boolean) as string[];
  const { data: people } = await createAdminClient().from('profiles').select('id,display_name').in('id', ids);
  const name = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const mine = plays.find((p) => p.user_id === profile.id);
  const otherId = d.challenger === profile.id ? d.opponent : d.challenger;
  const theirs = plays.find((p) => p.user_id === otherId);
  const both = !!mine?.finished_at && !!theirs?.finished_at;
  const title = d.kind === 'penali' ? 'Penali' : '60 sekundi';
  const playHref = d.kind === 'penali' ? `/igraj/penali/${d.id}` : `/igraj/60/${d.id}`;
  const myTurn = d.status !== 'done' && (!mine?.finished_at || (d.status === 'sudden' && (mine.sudden?.length ?? 0) < SUDDEN));
  const link = `${siteUrl()}/izazov/${d.code}`;
  let task: string | null = null;
  if (d.kind === 'sezdeset' && d.task_id && mine?.finished_at) {
    const { data } = await createAdminClient().from('game_tasks').select('prompt').eq('id', d.task_id).single();
    task = data?.prompt ?? null;
  }
  const verdictText = d.status === 'done' ? (!d.winner ? 'Neriješeno' : d.winner === profile.id ? 'Pobjeda!' : 'Poraz') : d.status === 'sudden' ? 'Neriješeno – raspucavanje' : 'U tijeku';

  const Side = ({ uid, p, show }: { uid: string | null; p?: (typeof plays)[number]; show: boolean }) => (
    <div className="flex flex-1 flex-col items-center gap-2 text-center">
      <Avatar name={uid ? name.get(uid) ?? '?' : '?'} size={52} />
      <span className="text-[15px] font-semibold">{uid ? name.get(uid) ?? '?' : 'Čeka se protivnik'}</span>
      <span className="h-display text-[40px] leading-none tabular-nums">{p?.finished_at && show ? p.score : '–'}</span>
      {d.kind === 'penali' && p && show && (
        <span className="flex flex-col gap-1 text-[18px]" aria-hidden>
          <span>{p.answers.map((a, i) => <span key={i}>{a.verdict === 'correct' ? '⚽' : '❌'}</span>)}</span>
          {p.sudden.length > 0 && (d.status === 'done' || (mine?.sudden.length ?? 0) >= SUDDEN || p.user_id === profile.id) && <span className="text-[14px]">{p.sudden.map((a, i) => <span key={i}>{a.verdict === 'correct' ? '⚽' : '❌'}</span>)}</span>}
        </span>
      )}
    </div>
  );

  return (
    <div className="stagger flex flex-col gap-6">
      <PageHeader title={title} back={{ href: '/igre', label: 'Igre' }} />
      {greska && <p role="alert" className="card border border-warn/30 text-[15px] text-warn">{greska}</p>}

      <section className="card flex flex-col gap-5 p-6">
        <span className={`eyebrow text-center ${d.winner === profile.id ? 'text-ok' : ''}`}>{verdictText}</span>
        <div className="flex items-start gap-4">
          <Side uid={profile.id} p={mine} show />
          <span className="pt-16 text-[20px] font-bold text-muted">:</span>
          <Side uid={otherId} p={theirs} show={both || d.status === 'done'} />
        </div>
        {!both && mine?.finished_at && <p className="text-center text-[14px] text-muted">Rezultat protivnika vidiš kad i on odigra.</p>}
        {myTurn && <Link href={playHref} className="btn-primary">{mine?.finished_at ? 'Raspucavanje' : mine ? 'Nastavi' : 'Igraj'}</Link>}
        {!d.opponent && d.challenger === profile.id && (
          <div className="flex flex-col gap-2 rounded-[14px] bg-surface-2 p-4">
            <p className="text-[15px] text-text-soft">Pošalji link bilo kome: tko ga prvi otvori, igra protiv tebe.</p>
            <ShareButton
              title={`${title} – izazov`}
              text={`${name.get(profile.id)} te izaziva na ${title} u De Ligt Akademiji${mine?.finished_at ? ` (${mine.score}${d.kind === 'penali' ? '/5' : ' točnih'})` : ''}. Možeš li bolje?`}
              url={link}
              label="Pošalji izazov"
            />
          </div>
        )}
        {d.status === 'done' && otherId && (
          <form action={rematch.bind(null, d.id)}><button className="btn-ghost w-full">Revanš</button></form>
        )}
      </section>

      {d.kind === 'sezdeset' && mine?.finished_at && (
        <section className="flex flex-col gap-3">
          {task && <p className="text-[15px] text-text-soft">Zadatak: <strong className="text-text">{task}</strong></p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {[mine, both ? theirs : undefined].map((p, k) => p && (
              <div key={k} className="card flex flex-col gap-2 p-4">
                <span className="text-[14px] font-semibold text-muted">{name.get(p.user_id)}</span>
                <ul className="flex flex-col gap-1">
                  {p.answers.map((a, i) => (
                    <li key={i} className={`text-[15px] ${a.verdict === 'correct' ? 'text-ok' : 'text-muted line-through'}`}>
                      {a.verdict === 'correct' ? '✓' : '✗'} {a.text}
                      {a.verdict !== 'correct' && a.reason && <span className="ml-1 text-[12px] no-underline">({a.reason})</span>}
                    </li>
                  ))}
                  {!p.answers.length && <li className="text-[14px] text-muted">Ništa upisano</li>}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
