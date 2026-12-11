import { AutoRefresh } from '@/components/AutoRefresh';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShareButton } from '@/components/ShareButton';
import { Avatar } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { anyPlays, canClose, getDuel, isRunKind, PENALTIES, SUDDEN } from '@/lib/duels';
import { gameMeta, playHref as hrefFor } from '@/lib/games';
import { createAdminClient } from '@/lib/supabase/admin';
import { siteUrl } from '@/lib/teams';
import { closeDuelAction, rematch } from '../actions';

export const dynamic = 'force-dynamic';

export default async function Duel({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ greska?: string }> }) {
  const { profile } = await requireMember();
  const id = Number((await params).id);
  const { greska } = await searchParams;
  const d = await getDuel(id);
  if (!d || (d.challenger !== profile.id && d.opponent !== profile.id)) notFound();
  const plays = await anyPlays(d);
  const ids = [d.challenger, d.opponent].filter(Boolean) as string[];
  const { data: people } = await createAdminClient().from('profiles').select('id,display_name,duel_rating').in('id', ids);
  const name = new Map((people ?? []).map((p) => [p.id, p.display_name]));
  const mine = plays.find((p) => p.user_id === profile.id);
  const otherId = d.challenger === profile.id ? d.opponent : d.challenger;
  const theirs = plays.find((p) => p.user_id === otherId);
  const both = !!mine?.finished_at && !!theirs?.finished_at;
  const penali = d.kind === 'penali';
  const run = isRunKind(d.kind);
  const meta = gameMeta(d.kind);
  const title = meta?.label ?? 'Dvoboj';
  // dvoboj uživo (npr. raspucavanje poslije penala) ostaje uživo – s trakom protivnikova rezultata
  const playHref = hrefFor(d.kind, d.id) + (d.live && d.live_start_at ? '?uzivo=1' : '');
  const myTurn = d.status !== 'done' && (!mine?.finished_at || (d.status === 'sudden' && (mine.sudden?.length ?? 0) < SUDDEN));
  const link = `${siteUrl()}/izazov/${d.code}`;
  const showTheirs = both || d.status === 'done';
  const showTheirSudden = d.status === 'done' || (mine?.sudden?.length ?? 0) >= SUDDEN;
  let task: string | null = null;
  if (d.kind === 'sezdeset' && d.task_id && mine?.finished_at) {
    const { data } = await createAdminClient().from('game_tasks').select('prompt').eq('id', d.task_id).single();
    task = data?.prompt ?? null;
  }
  const result = d.status === 'done' ? (!d.winner ? 'draw' : d.winner === profile.id ? 'win' : 'loss') : null;
  const headline = result === 'win' ? 'Pobjeda!' : result === 'loss' ? 'Poraz' : result === 'draw' ? 'Neriješeno' : d.status === 'sudden' ? 'Raspucavanje' : myTurn ? 'Tvoj red' : otherId ? `Čeka se ${name.get(otherId) ?? 'protivnik'}` : 'Čeka se protivnik';
  const myName = profile.display_name;
  const theirName = otherId ? name.get(otherId) ?? '?' : 'Bilo tko';

  const Row = ({ list, total, hidden }: { list?: { verdict: string }[]; total: number; hidden?: boolean }) => (
    <div className="flex justify-center gap-1.5">
      {Array.from({ length: total }, (_, i) => {
        const v = list?.[i]?.verdict;
        return (
          <span key={i} className={`flex h-8 w-8 items-center justify-center rounded-full text-[15px] ${!v || hidden ? 'bg-surface-2 text-muted' : v === 'correct' ? 'bg-ok/20' : 'bg-red/15'}`}>
            {!v || hidden ? '·' : v === 'correct' ? '⚽' : '🧤'}
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="stagger flex flex-col gap-6">
      <Link href="/igre" className="w-fit text-[14px] text-muted hover:text-text">← Igre</Link>
      {greska && <p role="alert" className="card border border-warn/30 text-[15px] text-warn">{greska}</p>}

      <section className={`relative overflow-hidden rounded-[24px] border p-6 ${result === 'win' ? 'border-ok/30 bg-[radial-gradient(100%_80%_at_50%_0%,rgba(95,208,138,0.18),rgba(31,31,35,1)_60%)]' : result === 'loss' ? 'border-red/25 bg-surface' : 'border-line bg-surface'}`}>
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="text-[13px] font-semibold text-muted">{meta?.icon} {title}</span>
          <h1 className={`h-display text-[30px] leading-tight ${result === 'win' ? 'text-ok' : ''}`}>{headline}</h1>
        </div>
        <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex flex-col items-center gap-2 text-center">
            <Avatar name={myName} size={60} ring={result === 'win' ? 'gold' : undefined} />
            <span className="line-clamp-1 text-[14px] font-semibold">{myName}</span>
          </div>
          <div className="h-display flex items-baseline gap-2 text-[52px] leading-none tabular-nums">
            <span>{mine?.finished_at ? mine.score : '–'}</span>
            <span className="text-[28px] text-muted">:</span>
            <span>{showTheirs && theirs?.finished_at ? theirs.score : '?'}</span>
          </div>
          <div className="flex flex-col items-center gap-2 text-center">
            {otherId ? <Avatar name={theirName} size={60} ring={result === 'loss' ? 'gold' : undefined} /> : <span aria-hidden className="flex h-[60px] w-[60px] items-center justify-center rounded-full border border-dashed border-line-strong text-[22px]">?</span>}
            <span className="line-clamp-1 text-[14px] font-semibold">{theirName}</span>
          </div>
        </div>

        {d.status === 'done' && (() => {
          const myDelta = d.challenger === profile.id ? d.delta_challenger : d.delta_opponent;
          const myRating = people?.find((p) => p.id === profile.id)?.duel_rating;
          if (myDelta == null) return null;
          return (
            <p className="mt-4 text-center text-[14px] text-text-soft">
              ⚔️ Rejting <span className={`font-bold tabular-nums ${myDelta > 0 ? 'text-ok' : myDelta < 0 ? 'text-red-text' : ''}`}>{myDelta > 0 ? `+${myDelta}` : myDelta}</span>
              {myRating != null && <span className="tabular-nums"> → {myRating}</span>}
            </p>
          );
        })()}

        {penali && (mine?.answers.length || theirs?.answers.length) ? (
          <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5">
            <div className="grid grid-cols-[64px_1fr] items-center gap-2 text-[12px] text-muted">
              <span className="truncate">{myName}</span><Row list={mine?.answers} total={PENALTIES} />
              <span className="truncate">{theirName}</span><Row list={theirs?.answers} total={PENALTIES} hidden={!showTheirs} />
            </div>
            {(d.status === 'sudden' || (mine?.sudden.length ?? 0) > 0 || (theirs?.sudden.length ?? 0) > 0) && (
              <>
                <span className="text-center text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Raspucavanje</span>
                <div className="grid grid-cols-[64px_1fr] items-center gap-2 text-[12px] text-muted">
                  <span className="truncate">{myName}</span><Row list={mine?.sudden} total={SUDDEN} />
                  <span className="truncate">{theirName}</span><Row list={theirs?.sudden} total={SUDDEN} hidden={!showTheirSudden} />
                </div>
              </>
            )}
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-2.5">
          {myTurn && <Link href={playHref} className="btn-primary text-[17px]">{d.status === 'sudden' ? 'Na raspucavanje' : mine ? 'Nastavi' : 'Igraj'}</Link>}
          {run && <p className="text-center text-[13px] text-muted">{meta?.rules[0]} Isti sadržaj za oboje – više bodova pobjeđuje.</p>}
          {!myTurn && !both && mine?.finished_at && otherId && <p className="text-center text-[14px] text-muted">{d.live ? <>🔴 {theirName} još igra uživo{!run && theirs?.answers?.length ? ` (${theirs.answers.length}/${d.question_ids?.length ?? 5})` : ''} – rezultat se sam osvježi.</> : <>{theirName} još nije odigrao. Rezultat vidiš čim odigra.</>}</p>}
          {d.status !== 'done' && d.status !== 'declined' && <AutoRefresh every={d.live ? 3000 : 5000} />}
          {canClose(d, profile.id, plays) && (
            <form action={closeDuelAction.bind(null, d.id)}><button className="w-full py-2 text-[14px] text-muted underline hover:text-text">{d.challenger === profile.id ? 'Povuci izazov' : 'Odbij izazov'}</button></form>
          )}
          {d.status === 'declined' && <p className="text-center text-[14px] text-muted">Izazov je povučen ili odbijen.</p>}
          {d.status === 'done' && otherId && (
            <form action={rematch.bind(null, d.id)}><button className="btn-ghost w-full">↻ Revanš</button></form>
          )}
        </div>
      </section>

      {!d.opponent && d.challenger === profile.id && (
        <section className="card flex flex-col gap-3 border border-red/30">
          <span className="eyebrow">Pošalji izazov</span>
          <p className="text-[15px] leading-relaxed text-text-soft">Tko prvi otvori link, igra protiv tebe – može i bez računa, napravi ga u par sekundi.</p>
          <ShareButton
            title={`${title} – izazov`}
            text={`${myName} te izaziva na ${title} u De Ligt Akademiji${mine?.finished_at ? ` (${mine.score}${penali ? '/5' : ` ${meta?.unit ?? 'bodova'}`})` : ''}. Možeš li bolje? ⚽`}
            url={link}
            label="Pošalji link"
          />
        </section>
      )}

      {d.kind === 'sezdeset' && mine?.finished_at && (
        <section className="flex flex-col gap-3">
          {task && <p className="text-[15px] text-text-soft">Zadatak: <strong className="text-text">{task}</strong></p>}
          <div className="grid grid-cols-2 gap-3">
            {[mine, showTheirs ? theirs : undefined].map((p, k) => p && (
              <div key={k} className="card flex flex-col gap-2 p-4">
                <span className="flex items-center gap-2 text-[14px] font-semibold"><Avatar name={name.get(p.user_id) ?? myName} size={24} />{name.get(p.user_id) ?? myName}</span>
                <ul className="flex flex-col gap-1">
                  {p.answers.map((a, i) => (
                    <li key={i} className={`text-[14px] ${a.verdict === 'correct' ? 'text-ok' : 'text-muted'}`}>
                      {a.verdict === 'correct' ? '✓' : '✗'} <span className={a.verdict === 'correct' ? '' : 'line-through'}>{a.text}</span>
                      {a.verdict !== 'correct' && a.reason && <span className="block pl-4 text-[12px]">{a.reason}</span>}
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
