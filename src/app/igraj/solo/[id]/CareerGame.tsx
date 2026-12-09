'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { careerGet, careerMore, careerTry } from '../actions';

type Row = { years: string; club: string; apps: string; goals: string; loan: boolean; national: boolean };
type View = Awaited<ReturnType<typeof careerGet>>;
type Guess = Awaited<ReturnType<typeof careerTry>>;

function Table({ rows, hidden = 0 }: { rows: Row[]; hidden?: number }) {
  const clubs = rows.filter((r) => !r.national);
  const nat = rows.filter((r) => r.national);
  const Line = ({ r }: { r: Row }) => (
    <tr className="animate-enter border-t border-line">
      <td className="whitespace-nowrap py-2 pl-2.5 pr-1.5 align-top text-[12.5px] tabular-nums text-muted sm:px-3 sm:text-[14px]">{r.years}</td>
      <td className="px-1.5 py-2 align-top font-semibold [overflow-wrap:anywhere] sm:px-3">
        {r.loan && <span className="mr-1 text-muted">→</span>}{r.club}
        {r.loan && <span className="ml-1.5 text-[12px] font-normal text-muted"><span className="sm:hidden">(pos.)</span><span className="hidden sm:inline">(posudba)</span></span>}
      </td>
      <td className="whitespace-nowrap py-2 pl-1.5 pr-2.5 text-right align-top tabular-nums text-text-soft sm:px-3">{r.apps} <span className="text-muted">({r.goals})</span></td>
    </tr>
  );
  return (
    <div className="overflow-x-auto rounded-[16px] border border-line">
      <table className="w-full text-left text-[14px] sm:text-[14.5px]">
        <thead className="bg-surface-2/70 text-[11px] uppercase tracking-wider text-muted">
          <tr><th className="py-1.5 pl-2.5 pr-1.5 font-semibold sm:px-3">Godine</th><th className="px-1.5 py-1.5 font-semibold sm:px-3">Klub</th><th className="whitespace-nowrap py-1.5 pl-1.5 pr-2.5 text-right font-semibold sm:px-3">Nast. (gol.)</th></tr>
        </thead>
        <tbody>
          {clubs.map((r, i) => <Line key={`c${i}`} r={r} />)}
          {nat.length > 0 && <tr className="bg-surface-2/50"><td colSpan={3} className="px-3 py-1 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">Reprezentacija</td></tr>}
          {nat.map((r, i) => <Line key={`n${i}`} r={r} />)}
          {Array.from({ length: hidden }, (_, i) => (
            <tr key={`h${i}`} className="border-t border-dashed border-line"><td colSpan={3} className="px-3 py-2"><span className="block h-3 w-2/3 rounded-full bg-surface-2" /></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Pogodi karijeru: klubovi se otkrivaju jedan po jedan – što ranije pogodiš, više bodova. */
export function CareerGame({ runId, back = '/igre' }: { runId: number; back?: string }) {
  const [view, setView] = useState<View>(null);
  const [guess, setGuess] = useState<Guess>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [record, setRecord] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    careerGet(runId).then(setView);
  }, [runId]);

  if (!view) return <div className="flex min-h-dvh items-center justify-center"><span aria-label="Učitavam" className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" /></div>;

  if (view.done) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col items-center justify-center gap-6 px-6 py-8 text-center">
        <span className="eyebrow">🔎 Pogodi karijeru · gotovo</span>
        <span className="h-display animate-pop text-[88px] leading-none">{view.score}</span>
        <span className="text-[15px] text-muted">bodova od {view.total * 10} mogućih</span>
        {record && <span className="animate-pop rounded-full bg-[#f2c14e]/15 px-3 py-1 text-[13px] font-bold text-[#f2c14e]">🏆 Novi osobni rekord!</span>}
        <ul className="card flex w-full flex-col gap-1.5 text-left">
          {view.results.map((r, i) => (
            <li key={i} className="flex items-center justify-between gap-3 text-[15px]">
              <span className={r.ok ? 'text-ok' : 'text-text-soft'}>{r.ok ? '✓' : '✗'} {r.answer}</span>
              <span className="tabular-nums text-muted">{r.points} b</span>
            </li>
          ))}
        </ul>
        <Link href={back} className="btn-primary w-full">{back === '/igre' ? 'Natrag na igre' : 'Rezultat dvoboja'}</Link>
      </div>
    );
  }

  const v = view;
  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    const g = await careerTry(runId, v.index, typed);
    setBusy(false);
    if (g) {
      setGuess(g);
      if (g.record) setRecord(true);
    }
  }
  async function more() {
    if (busy) return;
    setBusy(true);
    setView(await careerMore(runId, v.index));
    setBusy(false);
  }
  async function next() {
    setGuess(null);
    setTyped('');
    setView(await careerGet(runId));
    setTimeout(() => input.current?.focus(), 50);
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-5 px-5 pb-8 pt-4">
      <header className="flex items-center justify-between gap-3">
        <Link href={back} aria-label="Izađi" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface">✕</Link>
        <span className="text-[14px] font-semibold text-text-soft">Karijera {v.index + 1}/{v.total}</span>
        <span className="h-display text-[18px] tabular-nums">{guess ? guess.score : v.score} b</span>
      </header>

      <div key={v.index} className="flex flex-1 animate-enter flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="h-display text-[24px] leading-tight">Čija je ovo karijera?</h1>
          {!guess && <span className="shrink-0 rounded-full bg-ok/15 px-3 py-1 text-[13px] font-bold text-ok">vrijedi {v.points} b</span>}
        </div>
        <Table rows={guess ? guess.allRows : v.rows} hidden={guess ? 0 : v.totalRows - v.revealed} />
        <div className="flex-1" />

        {!guess ? (
          <div className="flex flex-col gap-2.5">
            <form onSubmit={submit} className="flex gap-2">
              <input ref={input} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Tko je to?" className="field min-h-[54px] flex-1 bg-surface" aria-label="Ime igrača" autoComplete="off" autoCapitalize="words" disabled={busy} />
              <button disabled={busy || !typed.trim()} className="btn-primary px-5">Pogodi</button>
            </form>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={more} disabled={busy || v.revealed >= v.totalRows} className="btn-ghost text-[14px]">Otkrij klub {v.revealed < v.totalRows ? `(${v.revealed}/${v.totalRows})` : ''}</button>
              <button type="button" onClick={() => submit()} disabled={busy} className="btn text-[14px] font-semibold text-muted">Ne znam</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className={`card flex items-center gap-3 border ${guess.ok ? 'animate-pop border-ok/40' : 'animate-shake border-red/40'}`}>
              <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[18px] font-bold text-bg ${guess.ok ? 'bg-ok' : 'bg-red'}`}>{guess.ok ? '✓' : '✗'}</span>
              <span className="flex flex-1 flex-col">
                <span className="h-display text-[20px] leading-tight">{guess.answer}</span>
                <span className="text-[13px] text-muted">{guess.ok ? `+${guess.points} bodova` : 'bez bodova'}</span>
              </span>
            </div>
            <button type="button" autoFocus onClick={next} className="btn-primary">{guess.finished ? 'Rezultat' : 'Sljedeća karijera'}</button>
          </div>
        )}
      </div>
    </div>
  );
}
