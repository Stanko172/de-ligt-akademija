'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '@/components/ui';
import { useLive } from '@/components/LiveProvider';
import { createLiveDuel, newDuel } from './actions';

type Member = { id: string; display_name: string };
type Game = 'penali' | 'sezdeset';

const GAMES: Record<Game, { icon: string; title: string; tagline: string; rules: string[] }> = {
  penali: {
    icon: '⚽',
    title: 'Penali',
    tagline: '5 pitanja, točan odgovor je gol',
    rules: ['Oboje pucate ista pitanja, svako ima svoj sat.', 'Neriješeno ide na raspucavanje.', 'Bez ograničenja – igraj koliko hoćeš.'],
  },
  sezdeset: {
    icon: '⏱',
    title: '60 sekundi',
    tagline: 'Nabroji što više u minuti',
    rules: ['Isti zadatak za oboje, npr. „klubovi sa žutim u grbu”.', 'Točno +1, netočno −1 – nasumično nabrajanje se ne isplati.', 'Do 10 igara dnevno.'],
  },
};

/** Odabir igre → donji list s protivnikom (avatari ekipe ili link za bilo koga). */
export function GamePicker({ members, sixtyLeft, me }: { members: Member[]; sixtyLeft: number; me: { id: string; name: string } }) {
  const router = useRouter();
  const { online, invite } = useLive();
  const [livePending, startTransition] = useTransition();
  const [liveError, setLiveError] = useState('');
  const [game, setGame] = useState<Game | null>(null);
  const [who, setWho] = useState<string>('link');
  const [state, action, pending] = useActionState(newDuel, undefined);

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

  const g = game ? GAMES[game] : null;
  const blocked = game === 'sezdeset' && sixtyLeft <= 0;
  const target = members.find((m) => m.id === who);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(GAMES) as Game[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => { setGame(k); setWho('link'); }}
            className="group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[22px] border border-line bg-surface p-4 text-left transition-[transform,background-color] duration-150 hover:bg-surface-2 active:scale-[0.98]"
          >
            <span aria-hidden className={`pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full blur-2xl ${k === 'penali' ? 'bg-ok/20' : 'bg-red/25'}`} />
            <span aria-hidden className="relative text-[40px] leading-none transition-transform duration-300 group-hover:scale-110">{GAMES[k].icon}</span>
            <span className="relative flex flex-col gap-1">
              <span className="h-display text-[20px] leading-tight">{GAMES[k].title}</span>
              <span className="text-[13px] leading-snug text-muted">{GAMES[k].tagline}</span>
              {k === 'sezdeset' && <span className="text-[11px] text-muted">još {Math.max(0, sixtyLeft)} danas</span>}
            </span>
          </button>
        ))}
      </div>

      {g && game && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="game-title">
          <button type="button" aria-label="Zatvori" onClick={() => setGame(null)} className="absolute inset-0 animate-fade bg-black/60 backdrop-blur-[2px]" />
          <form action={action} className="relative flex max-h-[90dvh] w-full max-w-[520px] animate-sheet flex-col gap-5 overflow-y-auto rounded-t-[28px] border border-line bg-bg px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-3 sm:rounded-[28px] sm:pb-6">
            <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-line-strong sm:hidden" />
            <input type="hidden" name="kind" value={game} />
            <input type="hidden" name="opponent" value={who} />
            <div className="flex items-start gap-3">
              <span aria-hidden className="text-[40px] leading-none">{g.icon}</span>
              <div className="flex flex-col gap-1">
                <h2 id="game-title" className="h-display text-[24px] leading-tight">{g.title}</h2>
                <ul className="flex flex-col gap-0.5 text-[14px] text-muted">{g.rules.map((r) => <li key={r}>· {r}</li>)}</ul>
              </div>
            </div>

            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Koga izazivaš?</legend>
              <div className="grid grid-cols-4 gap-2">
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

            {(state?.error || blocked || liveError) && <p role="alert" className="text-[14px] text-warn">{blocked ? 'Za danas si potrošio igre „60 sekundi”. Nove sutra – penali su neograničeni.' : liveError || state?.error}</p>}
            <button disabled={pending || blocked} className="btn-primary w-full text-[17px]">
              {pending ? 'Slažem igru…' : who === 'link' ? 'Igraj prvi, pa pošalji link' : `Izazovi ${target?.display_name ?? ''} – igraj prvi`}
            </button>
            {target && online.has(target.id) && !blocked && (
              <button
                type="button"
                disabled={livePending}
                onClick={() => startTransition(async () => {
                  setLiveError('');
                  const r = await createLiveDuel(game, target.id);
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
        </div>,
        document.body,
      )}
    </>
  );
}
