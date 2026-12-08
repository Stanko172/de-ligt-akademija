'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '@/components/ui';
import { useLive } from '@/components/LiveProvider';
import { GAMES, type GameId } from '@/lib/games';
import { checkTopic, createLiveDuel, newDuel, playSolo, sixtyTopics } from './actions';

type Member = { id: string; display_name: string };
type Rec = { mine: number; played: number; team: { score: number; name: string } | null };
type Topic = { id: number; prompt: string; example: string | null };

/** Sve igre na jednom popisu → list: „Igraj sam” ili „Izazovi” (suigrač, link, uživo). */
export function GamePicker({ members, sixtyLeft, me, records }: { members: Member[]; sixtyLeft: number; me: { id: string; name: string }; records: Partial<Record<GameId, Rec>> }) {
  const router = useRouter();
  const { online, invite } = useLive();
  const [game, setGame] = useState<GameId | null>(null);
  const [drag, setDrag] = useState(0);
  const [closing, setClosing] = useState(false);
  const dragStart = useRef<{ y: number; t: number } | null>(null);
  const close = () => {
    setClosing(true);
    setTimeout(() => { setGame(null); setClosing(false); setDrag(0); }, 240);
  };
  const [mode, setMode] = useState<'solo' | 'duel'>('solo');
  const [who, setWho] = useState('link');
  const [livePending, startLive] = useTransition();
  const [liveError, setLiveError] = useState('');
  const [duelState, duelAction, duelPending] = useActionState(newDuel, undefined);
  const [soloState, soloAction, soloPending] = useActionState(playSolo, undefined);

  // 60 sekundi: teme
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [customLeft, setCustomLeft] = useState(5);
  const [task, setTask] = useState<number | null>(null);
  const [own, setOwn] = useState('');
  const [ownOpen, setOwnOpen] = useState(false);
  const [topicMsg, setTopicMsg] = useState('');
  const [checking, startCheck] = useTransition();
  const [loadingTopics, startTopics] = useTransition();

  const loadTopics = () => startTopics(async () => {
    const r = await sixtyTopics();
    setTopics(r.topics);
    setCustomLeft(r.customLeft);
    setTask(r.topics[0]?.id ?? null);
  });

  useEffect(() => {
    if (!game) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setGame(null);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [game]);

  const open = (id: GameId) => {
    const g = GAMES.find((x) => x.id === id)!;
    setGame(id);
    setMode(g.solo ? 'solo' : 'duel');
    setWho('link');
    setLiveError('');
    setTopicMsg('');
    setOwn('');
    setOwnOpen(false);
    if (id === 'sezdeset') { setTopics(null); loadTopics(); }
  };

  const g = game ? GAMES.find((x) => x.id === game)! : null;
  const blocked = game === 'sezdeset' && sixtyLeft <= 0;
  const target = members.find((m) => m.id === who);
  const needTopic = game === 'sezdeset' && !task;
  const error = blocked ? 'Za danas si potrošio igre „60 sekundi” (10 dnevno). Ostale igre su neograničene.' : liveError || (mode === 'solo' ? soloState?.error : duelState?.error);

  const submitOwn = () => startCheck(async () => {
    setTopicMsg('');
    const r = await checkTopic(own);
    if (r.error || !r.task) { setTopicMsg(r.error ?? 'Nije uspjelo.'); return; }
    setTopics((t) => [r.task!, ...(t ?? []).filter((x) => x.id !== r.task!.id)].slice(0, 4));
    setTask(r.task.id);
    setOwn('');
    setOwnOpen(false);
    setCustomLeft((n) => n - 1);
  });

  return (
    <>
      <ul className="card flex flex-col divide-y divide-line p-0">
        {GAMES.map((x) => {
          const r = records[x.id];
          const leader = r?.team && r.team.name !== me.name ? r.team : null;
          return (
            <li key={x.id}>
              <button type="button" onClick={() => open(x.id)} className="flex min-h-[72px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-surface-2/60 active:bg-surface-2">
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-surface-2 text-[22px]">{x.icon}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-[16px] font-semibold leading-tight">
                    {x.label}
                    
                  </span>
                  <span className="truncate text-[12px] text-muted">{leader ? `Rekord ekipe ${leader.score} · ${leader.name}` : x.id === 'sezdeset' ? `${x.desc} · još ${Math.max(0, sixtyLeft)} danas` : x.desc}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end leading-tight">
                  {r?.played ? (
                    <>
                      <span className="h-display text-[20px] tabular-nums">{r.mine}</span>
                      <span className="text-[11px] text-muted">tvoj rekord</span>
                    </>
                  ) : (
                    <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[12px] font-bold text-text-soft">{x.solo ? 'Igraj' : '1 na 1'}</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {g && game && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="game-title">
          <button type="button" aria-label="Zatvori" onClick={close} className="absolute inset-0 animate-fade bg-black/60 backdrop-blur-[2px] transition-opacity duration-200" style={{ opacity: closing ? 0 : drag ? Math.max(0.2, 1 - drag / 400) : undefined }} />
          {/* omotač nosi povlačenje (animacija ulaska je na formi, pa se ne sudaraju) */}
          <div
            className="relative flex w-full max-w-[520px] justify-center"
            style={{ transform: closing ? 'translateY(100%)' : drag ? `translateY(${drag}px)` : undefined, transition: drag && !closing ? 'none' : 'transform 260ms cubic-bezier(.2,.8,.2,1)' }}
            onTouchStart={(e) => {
              const f = e.currentTarget.querySelector('form');
              // povlačenje samo kad je sadržaj na vrhu (inače korisnik skrola)
              dragStart.current = !f || f.scrollTop <= 0 ? { y: e.touches[0].clientY, t: Date.now() } : null;
            }}
            onTouchMove={(e) => {
              if (!dragStart.current) return;
              const dy = e.touches[0].clientY - dragStart.current.y;
              if (dy < 0 && !drag) { dragStart.current = null; return; }
              setDrag(Math.max(0, dy));
            }}
            onTouchEnd={() => {
              const st = dragStart.current;
              dragStart.current = null;
              if (!st) return;
              const fast = drag / Math.max(1, Date.now() - st.t) > 0.6;
              if (drag > 110 || (fast && drag > 30)) close();
              else setDrag(0);
            }}
          >
          <form
            action={mode === 'solo' ? soloAction : duelAction}
            className="relative flex max-h-[90dvh] w-full animate-sheet flex-col gap-5 overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[28px] border border-line bg-bg px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 sm:rounded-[28px] sm:pb-6"
            style={drag ? { overflowY: 'hidden' } : undefined}
          >
            <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" />
            <button type="button" onClick={close} aria-label="Zatvori" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-[18px] text-muted hover:bg-surface hover:text-text">✕</button>
            <input type="hidden" name="kind" value={game} />
            <input type="hidden" name="opponent" value={who} />
            {task && <input type="hidden" name="task" value={task} />}
            <div className="flex items-start gap-3 pr-10">
              <span aria-hidden className="text-[40px] leading-none">{g.icon}</span>
              <div className="flex flex-col gap-1">
                <h2 id="game-title" className="h-display text-[24px] leading-tight">{g.label}</h2>
                <ul className="flex flex-col gap-0.5 text-[14px] text-muted">{g.rules.map((r) => <li key={r}>· {r}</li>)}</ul>
              </div>
            </div>

            {g.solo && g.duel && (
              <div role="tablist" aria-label="Način igre" className="relative grid grid-cols-2 gap-1 rounded-[16px] bg-surface p-1">
                <span aria-hidden className="absolute inset-y-1 left-1 w-[calc(50%-6px)] rounded-[12px] bg-surface-2 shadow-sm transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none" style={{ transform: mode === 'duel' ? 'translateX(calc(100% + 4px))' : 'none' }} />
                {([['solo', game === 'veze' ? '🧩 Slagalica dana' : '🎯 Igraj sam'], ['duel', '⚔️ Izazovi nekoga']] as const).map(([m, label]) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`relative z-[1] min-h-11 rounded-[12px] text-[14px] font-semibold transition-colors duration-200 ${mode === m ? 'text-text' : 'text-muted hover:text-text'}`}>{label}</button>
                ))}
              </div>
            )}

            {game === 'sezdeset' && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 flex w-full items-center justify-between text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">
                  <span>Tema</span>
                  <button type="button" onClick={loadTopics} disabled={loadingTopics} className="min-h-8 px-1 text-[12px] font-semibold normal-case tracking-normal text-muted underline hover:text-text">↻ Druge teme</button>
                </legend>
                {!topics ? (
                  <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <span key={i} className="h-[52px] animate-pulse rounded-[14px] bg-surface" />)}</div>
                ) : topics.map((t) => (
                  <label key={t.id} className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[14px] border border-line px-3.5 py-2.5 has-[:checked]:border-red-text has-[:checked]:bg-red/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-text">
                    <input type="radio" name="topic" checked={task === t.id} onChange={() => setTask(t.id)} className="sr-only" />
                    <span className="flex min-w-0 flex-1 flex-col leading-snug">
                      <span className="text-[15px] font-semibold">{t.prompt}</span>
                      {t.example && <span className="text-[12px] text-muted">{t.example}</span>}
                    </span>
                  </label>
                ))}
                {ownOpen ? (
                  <div className="flex flex-col gap-2 rounded-[14px] border border-dashed border-line-strong p-3">
                    <label htmlFor="own-topic" className="text-[13px] text-muted">Svoja tema – AI provjeri je li jasna i ima li dovoljno odgovora</label>
                    <div className="flex gap-2">
                      <input id="own-topic" value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (own.trim().length >= 6) submitOwn(); } }} maxLength={140} autoFocus placeholder="npr. klubovi za koje je igrao Ibrahimović" className="field min-w-0 flex-1 bg-surface text-[15px]" />
                      <button type="button" onClick={submitOwn} disabled={checking || own.trim().length < 6} className="btn-ghost shrink-0 px-4 text-[14px]">{checking ? 'Provjeravam…' : 'Provjeri'}</button>
                    </div>
                    {topicMsg && <p role="alert" className="text-[13px] text-warn">{topicMsg}</p>}
                    <p className="text-[12px] text-muted">Još {Math.max(0, customLeft)} svojih tema danas</p>
                  </div>
                ) : (
                  <button type="button" onClick={() => setOwnOpen(true)} disabled={customLeft <= 0} className="min-h-11 rounded-[14px] border border-dashed border-line-strong text-[14px] font-semibold text-text-soft hover:text-text disabled:opacity-50">✏️ Upiši svoju temu{customLeft <= 0 ? ' (sutra opet)' : ''}</button>
                )}
              </fieldset>
            )}

            <div className="-mt-5 grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none" style={{ gridTemplateRows: mode === 'duel' ? '1fr' : '0fr', opacity: mode === 'duel' ? 1 : 0 }} inert={mode !== 'duel'} aria-hidden={mode !== 'duel'}>
              <div className="min-h-0 overflow-hidden">
                <div className="pt-5">
              <fieldset className="flex flex-col gap-2.5">
                <legend className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Koga izazivaš?</legend>
                <div className="grid grid-cols-4 gap-2 [&>label]:min-w-0">
                  <label className="flex cursor-pointer flex-col items-center gap-1.5 rounded-[16px] border border-line p-2 text-center has-[:checked]:border-red-text has-[:checked]:bg-red/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-text">
                    <input type="radio" name="who" value="link" checked={who === 'link'} onChange={() => setWho('link')} className="sr-only" />
                    <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-2 text-[18px]">🔗</span>
                    <span className="text-[12px] font-semibold leading-tight">Bilo tko</span>
                  </label>
                  {members.map((m) => (
                    <label key={m.id} className="flex cursor-pointer flex-col items-center gap-1.5 rounded-[16px] border border-line p-2 text-center has-[:checked]:border-red-text has-[:checked]:bg-red/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-text">
                      <input type="radio" name="who" value={m.id} checked={who === m.id} onChange={() => setWho(m.id)} className="sr-only" />
                      <span className="relative"><Avatar name={m.display_name} size={44} />{online.has(m.id) && <span aria-label="online" className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-bg bg-ok" />}</span>
                      <span className="line-clamp-1 w-full text-[12px] font-semibold leading-tight">{m.display_name}</span>
                    </label>
                  ))}
                </div>
                <p className="text-[13px] text-muted">{who === 'link' ? 'Dobit ćeš link koji možeš poslati bilo kome – i onima koji još nemaju račun.' : `Odigraš sad, ${target?.display_name} kad stigne – ne moraš ga čekati.`}</p>
              </fieldset>
                </div>
              </div>
            </div>

            {error && <p role="alert" className="text-[14px] text-warn">{error}</p>}
            {mode === 'solo' ? (
              <button disabled={soloPending || blocked || needTopic} className="btn-primary w-full text-[17px]">{soloPending ? 'Slažem igru…' : game === 'veze' ? 'Otvori slagalicu dana' : 'Igraj'}</button>
            ) : (
              <button disabled={duelPending || blocked || needTopic} className="btn-primary w-full text-[17px]">
                {duelPending ? 'Slažem igru…' : who === 'link' ? 'Igraj prvi, pa pošalji link' : `Izazovi ${target?.display_name ?? ''} – igraj prvi`}
              </button>
            )}
            {mode === 'duel' && target && online.has(target.id) && !blocked && (
              <button
                type="button"
                disabled={livePending || needTopic}
                onClick={() => startLive(async () => {
                  setLiveError('');
                  const r = await createLiveDuel(game, target.id, task ?? undefined);
                  if (!r.id) { setLiveError(r.error ?? 'Nije uspjelo.'); return; }
                  invite({ duelId: r.id, from: me.id, fromName: me.name, kind: game, to: target.id });
                  router.push(`/igraj/uzivo/${r.id}`);
                })}
                className="btn-ghost w-full border-red/50 text-[15px] hover:bg-red/10"
              >
                <span aria-hidden className="relative mr-2 inline-flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ok" /></span>
                {livePending ? 'Šaljem poziv…' : `${target.display_name} je online – igrajte uživo`}
              </button>
            )}
          </form>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
