'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Question } from '@/lib/data';
import { AnswerInput } from './AnswerInput';
import { QuestionBody } from './QuestionBody';

type Verdict = 'correct' | 'partial' | 'wrong';
type Open =
  | { done: true }
  | { done?: false; index: number; total: number; question: Question; limitMs: number; remainingMs: number; score: number; answers: { verdict: Verdict; points: number }[] };
type Answered = {
  verdict: Verdict;
  points: number;
  score: number;
  reason?: string;
  byAi?: boolean;
  listHits?: number[];
  colHits?: boolean[];
  question: Question;
  finished: boolean;
  timedOut: boolean;
} | null;

const UI: Record<Verdict, { label: string; color: string; seg: string; icon: string }> = {
  correct: { label: 'Točno', color: 'text-ok', seg: 'bg-ok', icon: '✓' },
  partial: { label: 'Napola', color: 'text-warn', seg: 'bg-warn', icon: '½' },
  wrong: { label: 'Netočno', color: 'text-red-text', seg: 'bg-red', icon: '✗' },
};

/** Igra s odbrojavanjem (dnevni kviz, penali, kviz ekipe): pitanja dolaze jedno po jedno sa servera. */
export function PlayFlow({
  title,
  open,
  answer,
  doneHref,
  exitHref,
  style = 'points',
}: {
  title: string;
  open: (index: number) => Promise<Open>;
  answer: (index: number, text: string, slots?: string[]) => Promise<Answered>;
  doneHref: string;
  exitHref: string;
  style?: 'points' | 'penalty';
}) {
  const router = useRouter();
  const [cur, setCur] = useState<Extract<Open, { index: number }> | null>(null);
  const [history, setHistory] = useState<Verdict[]>([]);
  const [result, setResult] = useState<Answered>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [left, setLeft] = useState(0);
  const deadline = useRef(0);
  const sent = useRef(false);
  const expired = useRef(false);

  const load = useCallback(async (i: number) => {
    setError('');
    setResult(null);
    try {
      const r = await open(i);
      if (r.done) {
        router.replace(doneHref);
        return;
      }
      sent.current = false;
      expired.current = false;
      deadline.current = Date.now() + r.remainingMs;
      setLeft(r.remainingMs);
      setHistory(r.answers.map((a) => a.verdict));
      setCur(r);
      window.scrollTo({ top: 0 });
    } catch {
      setError('Veza je pukla. Provjeri internet i probaj ponovno.');
    }
  }, [open, router, doneHref]);

  useEffect(() => {
    load(0);
  }, [load]);

  const submit = useCallback(async (text: string, slots?: string[]) => {
    if (!cur || sent.current) return;
    sent.current = true;
    setBusy(true);
    try {
      const r = await answer(cur.index, text, slots);
      if (!r) {
        // već odgovoreno (npr. drugi tab) – samo idi na sljedeće
        await load(cur.index + 1);
        return;
      }
      setResult(expired.current ? { ...r, timedOut: true } : r);
      setHistory((h) => [...h, r.verdict]);
    } catch {
      sent.current = false;
      setError('Odgovor se nije poslao. Probaj ponovno.');
    } finally {
      setBusy(false);
    }
  }, [cur, answer, load]);

  // odbrojavanje; kad istekne, šalje se prazan odgovor (pitanje je promašeno)
  useEffect(() => {
    if (!cur || result) return;
    const t = setInterval(() => {
      const l = Math.max(0, deadline.current - Date.now());
      setLeft(l);
      if (l <= 0) {
        clearInterval(t);
        expired.current = true;
        submit('');
      }
    }, 200);
    return () => clearInterval(t);
  }, [cur, result, submit]);

  if (error && !cur) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-[16px] text-text-soft">{error}</p>
        <button type="button" onClick={() => load(0)} className="btn-primary">Probaj ponovno</button>
      </div>
    );
  }
  if (!cur) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[640px] items-center justify-center">
        <span aria-label="Učitavam" className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" />
      </div>
    );
  }

  const q = result?.question ?? cur.question;
  const frac = cur.limitMs ? left / cur.limitMs : 0;
  const secs = Math.ceil(left / 1000);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-6 px-6 pb-8 pt-4">
      <header className="sticky top-0 z-10 -mx-6 flex flex-col gap-3 bg-bg/95 px-6 pb-3 pt-2 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <span className="h-display text-[18px]">
            {title} <span className="text-muted">· {cur.index + 1}/{cur.total}</span>
          </span>
          {style === 'points' ? (
            <span className="h-display text-[18px] tabular-nums text-red-text">{result ? result.score : cur.score} b</span>
          ) : (
            <span className="flex gap-1 text-[16px]" aria-label="Penali">
              {Array.from({ length: cur.total }, (_, k) => (
                <span key={k} aria-hidden>{history[k] === 'correct' ? '⚽' : history[k] ? '❌' : '·'}</span>
              ))}
            </span>
          )}
        </div>
        <div className="flex gap-1.5" aria-hidden>
          {Array.from({ length: cur.total }, (_, idx) => {
            const v = history[idx];
            return <span key={idx} className={`h-2 flex-1 rounded-full ${v ? UI[v].seg : idx === cur.index ? 'bg-text/80' : 'bg-line-strong'}`} />;
          })}
        </div>
        {!result && (
          <div className="flex items-center gap-3" role="timer" aria-label={`Još ${secs} sekundi`}>
            <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-line">
              <span className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-linear ${frac < 0.25 ? 'bg-red' : 'bg-text-soft'}`} style={{ width: `${frac * 100}%` }} />
            </span>
            <span className={`w-8 text-right text-[14px] font-bold tabular-nums ${frac < 0.25 ? 'text-red-text' : 'text-text-soft'}`}>{secs}s</span>
          </div>
        )}
      </header>

      <div key={`${q.id}-${cur.index}`} className="flex flex-1 animate-enter flex-col gap-5">
        <QuestionBody q={q} reveal={!!result} hits={result?.listHits?.map((n) => q.list_items?.[n]?.answer ?? '')} />
        {q.revealed_item && !(q.format === 'Nabrajanje' || q.format === 'Damoklov mač') && <p className="text-[15px] text-text-soft">Otkrivamo: <strong className="text-text">{q.revealed_item}</strong></p>}
        <div className="flex-1" />

        {!result && <AnswerInput q={cur.question} busy={busy} onSubmit={submit} />}
        {error && cur && <p role="alert" className="text-[14px] text-red-text">{error}</p>}

        {result && (
          <div className="flex flex-col gap-4">
            <div className={`card flex flex-col gap-2 border ${result.verdict === 'correct' ? 'border-ok/40 animate-pop' : result.verdict === 'partial' ? 'border-warn/40 animate-pop' : 'border-red/40 animate-shake'}`}>
              <span className={`flex flex-wrap items-center gap-2 text-[17px] font-bold ${UI[result.verdict].color}`}>
                <span aria-hidden>{style === 'penalty' ? (result.verdict === 'correct' ? '⚽' : '❌') : UI[result.verdict].icon}</span>
                {style === 'penalty' ? (result.verdict === 'correct' ? 'Gol!' : result.timedOut ? 'Isteklo vrijeme – promašaj' : 'Promašaj') : result.timedOut ? 'Isteklo vrijeme' : UI[result.verdict].label}
                {style === 'points' && result.points > 0 && <span className="rounded-full bg-ok/15 px-2.5 py-0.5 text-[13px] font-semibold text-ok">+{result.points}</span>}
                {result.reason && !result.byAi && <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[13px] font-semibold text-text-soft">{result.reason}</span>}
              </span>
              {q.list_items?.length && (q.format === 'Nabrajanje' || q.format === 'Damoklov mač') ? (
                <ul className="flex flex-col gap-1">
                  {q.list_items.map((it, idx) => (
                    <li key={idx} className={`text-[16px] font-semibold ${result.listHits?.includes(idx) ? 'text-ok' : 'text-text'}`}>{result.listHits?.includes(idx) ? '✓ ' : ''}{it.answer}</li>
                  ))}
                </ul>
              ) : q.format === 'Asocijacija' && q.list_items?.length ? (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {q.list_items.map((it, k) => (
                      <span key={k} className={`rounded-[10px] px-2.5 py-1.5 text-[14px] font-semibold ${result.colHits?.[k] ? 'bg-ok/15 text-ok' : 'bg-surface-2 text-text'}`}>{'ABCD'[k]} = {it.answer}</span>
                    ))}
                  </div>
                  <span className="h-display text-[22px]">{q.answer}</span>
                </div>
              ) : (
                <span className="h-display text-[22px] text-text">{q.answer}</span>
              )}
              {result.byAi && result.reason && <p className="text-[14px] leading-relaxed text-text-soft">✦ {result.reason}</p>}
              {q.explanation && <p className="text-[15px] leading-relaxed text-text-soft">{q.explanation}</p>}
            </div>
            <button type="button" autoFocus onClick={() => (result.finished ? router.replace(doneHref) : load(cur.index + 1))} className="btn-primary w-full animate-enter [animation-delay:120ms]">
              {result.finished ? 'Rezultati' : 'Dalje'}
            </button>
          </div>
        )}
      </div>
      {!result && <Link href={exitHref} className="text-center text-[13px] text-muted">Izađi (sat i dalje teče)</Link>}
    </div>
  );
}
