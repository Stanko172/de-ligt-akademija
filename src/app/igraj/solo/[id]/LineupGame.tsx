'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { lineupEnd, lineupGet, lineupGo, lineupType } from '../actions';

type View = NonNullable<Awaited<ReturnType<typeof lineupGet>>> & { hit?: boolean; record?: boolean };

/** Imenuj postavu: 2 minute, upisuj igrače (prezime je dovoljno), pronađeni se pojavljuju na terenu. */
export function LineupGame({ runId, back = '/igre' }: { runId: number; back?: string }) {
  const [v, setV] = useState<View | null>(null);
  const [typed, setTyped] = useState('');
  const [left, setLeft] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null);
  const deadline = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const ending = useRef(false);

  const apply = (x: View | null) => {
    if (!x) return;
    setV(x);
    deadline.current = Date.now() + x.remainingMs;
    setLeft(x.remainingMs);
  };

  useEffect(() => {
    lineupGet(runId).then((x) => apply(x as View));
  }, [runId]);

  useEffect(() => {
    if (!v || !v.started || v.done) return;
    const t = setInterval(async () => {
      const l = Math.max(0, deadline.current - Date.now());
      setLeft(l);
      if (l <= 0 && !ending.current) {
        ending.current = true;
        clearInterval(t);
        apply((await lineupEnd(runId)) as View);
      }
    }, 200);
    return () => clearInterval(t);
  }, [v, runId]);

  if (!v) return <div className="flex min-h-dvh items-center justify-center"><span aria-label="Učitavam" className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" /></div>;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    input.current?.focus(); // tipkovnica ostaje otvorena
    const t = typed.trim();
    if (!t) return;
    setTyped('');
    const x = (await lineupType(runId, t)) as View | null;
    if (x) {
      setFlash(x.hit ? 'hit' : 'miss');
      setTimeout(() => setFlash(null), 600);
      setV(x);
    }
  }

  // redovi po formaciji (vratar dolje)
  const lines = [1, ...v.formation.split('-').map((n) => Number(n) || 0)];
  const rows: { p: View['players'][number]; i: number }[][] = [];
  let k = 0;
  for (const n of lines) {
    rows.push(v.players.slice(k, k + n).map((p, j) => ({ p, i: k + j })));
    k += n;
  }
  const secs = Math.ceil(left / 1000);

  if (!v.started) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-6 pb-8 pt-6">
        <Link href={back} className="w-fit text-[14px] text-muted">← Natrag</Link>
        <div className="flex flex-1 flex-col justify-center gap-6 py-10">
          <span className="eyebrow">📋 Imenuj postavu</span>
          <h1 className="h-display text-[30px] leading-tight">{v.title}</h1>
          <p className="text-[16px] leading-relaxed text-text-soft">Imaš 2 minute da nabrojiš svih {v.total} igrača prve postave ({v.formation}). Prezime je dovoljno, redoslijed nije bitan.</p>
        </div>
        <button type="button" onClick={async () => apply((await lineupGo(runId)) as View)} className="btn-primary w-full text-[17px]">Kreni – sat počinje</button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-4 px-5 pb-8 pt-4">
      <header className="flex items-center justify-between gap-3">
        <Link href={back} aria-label="Izađi" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface">✕</Link>
        <span className="truncate text-[14px] font-semibold text-text-soft">{v.title}</span>
        <span className="h-display text-[18px] tabular-nums">{v.found}/{v.total}</span>
      </header>
      {!v.done && (
        <div className="flex items-center gap-3" role="timer" aria-label={`Još ${secs} sekundi`}>
          <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-line">
            <span className={`absolute inset-y-0 left-0 rounded-full ${left < 20000 ? 'bg-red' : 'bg-ok'}`} style={{ width: `${(left / 120000) * 100}%`, transition: 'width 200ms linear' }} />
          </span>
          <span className={`w-10 text-right text-[15px] font-bold tabular-nums ${secs <= 10 ? 'animate-pulse text-red-text' : ''}`}>{secs}s</span>
        </div>
      )}

      <div className={`relative overflow-hidden rounded-[18px] border bg-[linear-gradient(180deg,#15382a_0%,#123024_100%)] px-2 py-5 transition-colors ${flash === 'hit' ? 'border-ok' : flash === 'miss' ? 'border-red' : 'border-ok/20'}`}>
        <div aria-hidden className="pointer-events-none absolute inset-x-3 top-1/2 border-t border-white/15" />
        <div className="relative flex flex-col-reverse gap-4">
          {rows.map((row, r) => (
            <div key={r} className="flex justify-around gap-1">
              {row.map(({ p, i }) => (
                <div key={i} className="flex w-[22%] max-w-[92px] flex-col items-center gap-1 text-center">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-[14px] font-bold tabular-nums ${p.found ? 'animate-pop border-ok bg-ok/30 text-white' : p.name ? 'border-warn bg-warn/20 text-warn' : 'border-white/40 bg-white/10 text-white/80'}`}>{p.number ?? ''}</span>
                  <span className={`min-h-[28px] text-[11.5px] font-semibold leading-tight ${p.found ? 'text-white' : p.name ? 'text-warn' : 'text-white/30'}`}>{p.name || '???'}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {!v.done ? (
        <>
          <form onSubmit={send} className="flex gap-2">
            <input ref={input} autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Upiši igrača i Enter" className="field min-h-[54px] flex-1 bg-surface" aria-label="Igrač" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="send" />
            <button className="btn-primary w-14 px-0 text-[22px]" aria-label="Provjeri" onPointerDown={(e) => e.preventDefault()}>↵</button>
          </form>
          <button type="button" onClick={async () => apply((await lineupEnd(runId)) as View)} className="btn text-[14px] font-semibold text-muted">Odustajem – pokaži postavu</button>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 pt-2 text-center">
          <span className="h-display text-[48px] leading-none">{v.found}/{v.total}</span>
          {v.record && <span className="rounded-full bg-[#f2c14e]/15 px-3 py-1 text-[13px] font-bold text-[#f2c14e]">🏆 Novi osobni rekord!</span>}
          <p className="text-[15px] text-text-soft">{v.found === v.total ? 'Cijela postava! Majstorski.' : v.found >= 8 ? 'Odlično pamćenje.' : 'Žuto su oni koje nisi pogodio.'}</p>
          <Link href={back} className="btn-primary w-full">{back === '/igre' ? 'Natrag na igre' : 'Rezultat dvoboja'}</Link>
        </div>
      )}
    </div>
  );
}
