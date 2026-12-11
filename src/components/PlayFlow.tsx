'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type React from 'react';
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

export type Intro = { eyebrow: string; title: string; rules: string[]; cta?: string };

const UI: Record<Verdict, { label: string; color: string; seg: string; icon: string; tile: string }> = {
  correct: { label: 'Točno', color: 'text-ok', seg: 'bg-ok', icon: '✓', tile: 'bg-ok' },
  partial: { label: 'Napola', color: 'text-warn', seg: 'bg-warn', icon: '½', tile: 'bg-warn' },
  wrong: { label: 'Netočno', color: 'text-red-text', seg: 'bg-red', icon: '✗', tile: 'bg-red' },
};

/** Igra s odbrojavanjem (dnevni kviz, penali, kviz ekipe):
 *  uvod → 3-2-1 → pitanja jedno po jedno sa servera → završni ekran. Sat kreće tek kad igrač pritisne „Kreni”. */
export function PlayFlow({
  title: titleProp,
  open,
  answer,
  doneHref,
  doneLabel = 'Rezultati',
  exitHref,
  style = 'points',
  intro,
  fresh = true,
  aside,
}: {
  title: string;
  open: (index: number) => Promise<Open>;
  answer: (index: number, text: string, slots?: string[]) => Promise<Answered>;
  doneHref: string;
  doneLabel?: string;
  exitHref: string;
  style?: 'points' | 'penalty' | 'survival';
  intro?: Intro;
  /** false = igra je već započeta (nastavak): bez uvoda, sat već teče */
  fresh?: boolean;
  /** npr. traka uživo s rezultatom protivnika */
  aside?: React.ReactNode;
}) {
  const router = useRouter();
  // naslov iz prvog prikaza: osvježenje stranice na kraju igre (npr. dvoboj prelazi u raspucavanje) ne smije promijeniti naslov odigrane faze
  const [title] = useState(titleProp);
  const [phase, setPhase] = useState<'intro' | 'countdown' | 'play' | 'summary'>(intro && fresh ? 'intro' : 'play');
  const [count, setCount] = useState(3);
  const [cur, setCur] = useState<Extract<Open, { index: number }> | null>(null);
  const [history, setHistory] = useState<Verdict[]>([]);
  const [result, setResult] = useState<Answered>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [left, setLeft] = useState(0);
  const deadline = useRef(0);
  const sent = useRef(false);
  const expired = useRef(false);

  const load = useCallback(async (i: number) => {
    setError('');
    setLoading(true);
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
      setResult(null);
      setCur(r);
      window.scrollTo({ top: 0 });
    } catch {
      setError('Veza je pukla. Provjeri internet i probaj ponovno.');
    } finally {
      setLoading(false);
    }
  }, [open, router, doneHref]);

  // nastavak započete igre ili kraj odbrojavanja: učitaj pitanje
  const preloaded = useRef(false);
  useEffect(() => {
    if (phase === 'play' && !cur && !preloaded.current) load(0);
  }, [phase, cur, load]);

  // kraj igre: zaboravi zapamćene stranice (rezultati, liste izazova) da se odmah vidi novo stanje
  useEffect(() => {
    if (phase === 'summary') router.refresh();
  }, [phase, router]);

  // 3-2-1
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      // prvo pitanje se učitava dok traje "kreni!" pa nema praznog ekrana
      if (!preloaded.current) { preloaded.current = true; load(0); }
      const t = setTimeout(() => setPhase('play'), 500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setCount((c) => c - 1), 800);
    return () => clearTimeout(t);
  }, [phase, count, load]);

  const submit = useCallback(async (text: string, slots?: string[]) => {
    if (!cur || sent.current) return;
    sent.current = true;
    setBusy(true);
    try {
      const r = await answer(cur.index, text, slots);
      if (!r) {
        await load(cur.index + 1);
        return;
      }
      setResult(expired.current ? { ...r, timedOut: true } : r);
      setHistory((h) => [...h, r.verdict]);
      if ('vibrate' in navigator) navigator.vibrate(r.verdict === 'correct' ? 30 : [20, 40, 20]);
    } catch {
      sent.current = false;
      setError('Odgovor se nije poslao. Probaj ponovno.');
    } finally {
      setBusy(false);
    }
  }, [cur, answer, load]);

  // sat pitanja; kad istekne, šalje se prazan odgovor
  useEffect(() => {
    if (phase !== 'play' || !cur || result) return;
    const t = setInterval(() => {
      const l = Math.max(0, deadline.current - Date.now());
      setLeft(l);
      if (l <= 0) {
        clearInterval(t);
        expired.current = true;
        submit('');
      }
    }, 100);
    return () => clearInterval(t);
  }, [phase, cur, result, submit]);

  // ───────── Uvod ─────────
  if (phase === 'intro' && intro) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-6 pb-8 pt-6">
        <Link href={exitHref} className="w-fit text-[14px] text-muted hover:text-text">← Natrag</Link>
        <div className="flex flex-1 flex-col justify-center gap-8 py-10">
          <div className="flex flex-col gap-3">
            <span className="eyebrow">{intro.eyebrow}</span>
            <h1 className="h-display text-[34px] leading-[1.05]">{intro.title}</h1>
          </div>
          <ul className="flex flex-col gap-3.5">
            {intro.rules.map((r, i) => (
              <li key={i} className="flex animate-enter items-start gap-3 text-[16px] leading-snug text-text-soft" style={{ animationDelay: `${i * 70}ms` }}>
                <span aria-hidden className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red/15 text-[12px] font-bold text-red-text">{i + 1}</span>
                {r}
              </li>
            ))}
          </ul>
        </div>
        <button type="button" onClick={() => { setCount(3); setPhase('countdown'); }} className="btn-primary w-full text-[17px]">
          {intro.cta ?? 'Kreni'}
        </button>
      </div>
    );
  }

  // ───────── 3-2-1 ─────────
  if (phase === 'countdown') {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-label={count > 0 ? `Počinje za ${count}` : 'Kreće'}>
        <span key={count} className="h-display animate-count text-[120px] leading-none text-red-text">{count > 0 ? count : 'Kreni!'}</span>
      </div>
    );
  }

  // ───────── Završni ekran ─────────
  if (phase === 'summary') {
    const goals = history.filter((v) => v === 'correct').length;
    const final = result?.score ?? 0;
    const n = history.length;
    return (
      <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col items-center justify-center gap-7 px-6 pb-8 pt-6 text-center">
        <span className="eyebrow">{title} · gotovo</span>
        <div className="flex flex-col items-center gap-1">
          <span className="h-display animate-pop text-[88px] leading-none"><CountUp to={style === 'points' ? final : goals} /></span>
          <span className="text-[16px] text-muted">{style === 'penalty' ? `${goals === 1 ? 'gol' : goals > 1 && goals < 5 ? 'gola' : 'golova'} od ${n}` : style === 'survival' ? `${goals === 1 ? 'točan' : 'točnih'} zaredom` : `bodova · ${goals}/${n} točno`}</span>
          {(result as { record?: boolean } | null)?.record && <span className="mt-2 animate-pop rounded-full bg-[#f2c14e]/15 px-3 py-1 text-[13px] font-bold text-[#f2c14e]">🏆 Novi osobni rekord!</span>}
        </div>
        {style !== 'survival' && <div className="flex flex-wrap justify-center gap-2" aria-hidden>
          {history.map((v, i) => (
            <span key={i} className={`flex h-11 w-11 animate-pop items-center justify-center rounded-[12px] text-[18px] font-bold ${style === 'penalty' ? 'bg-surface-2' : `${UI[v].tile} text-bg`}`} style={{ animationDelay: `${300 + i * 90}ms` }}>
              {style === 'penalty' ? (v === 'correct' ? '⚽' : '🧤') : UI[v].icon}
            </span>
          ))}
        </div>}
        <p className="max-w-[340px] text-[16px] leading-relaxed text-text-soft">
          {style === 'survival'
            ? goals >= 15 ? 'Nevjerojatan niz!' : goals >= 8 ? 'Odličan niz. Može li bolje?' : goals >= 3 ? 'Solidno. Probaj ponovno!' : 'Kratko je trajalo. Revanš?'
            : style === 'penalty' && title === 'Raspucavanje'
            ? 'Raspucavanje je gotovo – pogledaj tko je slavio.'
            : style === 'penalty'
            ? goals >= 4 ? 'Hladna glava s bijele točke.' : goals >= 2 ? 'Solidno. Sad čekamo protivnika.' : 'Vratar je danas bio raspoložen.'
            : goals === n ? 'Savršeno! Sve točno.' : goals >= n * 0.7 ? 'Odlično odigrano.' : goals >= n * 0.4 ? 'Solidno. Sutra još bolje.' : 'Težak dan. Sutra je novi kviz.'}
        </p>
        <Link href={doneHref} replace className="btn-primary w-full">{doneLabel}</Link>
      </div>
    );
  }

  // ───────── Igra ─────────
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
  const urgent = !result && secs <= 5;
  const goals = history.filter((v) => v === 'correct').length;

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-5 px-5 pb-8 pt-3">
      <header className="sticky top-0 z-10 -mx-5 flex flex-col gap-2.5 bg-bg/95 px-5 pb-3 pt-2 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <Link href={exitHref} aria-label="Izađi (sat i dalje teče)" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-text">
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </Link>
          <span className="flex-1 text-center text-[14px] font-semibold text-text-soft">
            {style === 'survival' ? <>{title} · pitanje <span className="tabular-nums text-text">{cur.index + 1}</span></> : <>{title} · <span className="tabular-nums text-text">{cur.index + 1}</span>/{cur.total}</>}
          </span>
          <span className="relative min-w-12 text-right">
            <span className="h-display text-[18px] tabular-nums">{style === 'points' ? (result ? result.score : cur.score) : style === 'survival' ? `🔥 ${goals}` : `⚽ ${goals}`}</span>
            {result && result.points > 0 && (
              <span key={`${cur.index}-pts`} aria-hidden className="absolute -top-1 right-0 animate-float-up text-[14px] font-bold text-ok">+{result.points}</span>
            )}
          </span>
        </div>
        {style !== 'survival' && <div className="flex gap-1" aria-hidden>
          {Array.from({ length: cur.total }, (_, idx) => {
            const v = history[idx];
            return <span key={idx} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${v ? UI[v].seg : idx === cur.index ? 'bg-text/70' : 'bg-line-strong'}`} />;
          })}
        </div>}
        {!result && (
          <div className="flex items-center gap-3" role="timer" aria-label={`Još ${secs} sekundi`}>
            <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-line">
              <span className={`absolute inset-y-0 left-0 rounded-full ${frac < 0.25 ? 'bg-red' : frac < 0.5 ? 'bg-warn' : 'bg-ok'}`} style={{ width: `${frac * 100}%`, transition: 'width 100ms linear, background-color 300ms' }} />
            </span>
            <span className={`w-9 text-right text-[15px] font-bold tabular-nums ${urgent ? 'animate-pulse text-red-text' : 'text-text-soft'}`}>{secs}s</span>
          </div>
        )}
        {aside}
      </header>

      <div key={`${q.id}-${cur.index}`} className="flex flex-1 animate-enter flex-col gap-5">
        <QuestionBody q={q} reveal={!!result} hits={result?.listHits?.map((n) => q.list_items?.[n]?.answer ?? '')} />
        {q.revealed_item && !(q.format === 'Nabrajanje' || q.format === 'Damoklov mač') && <p className="text-[15px] text-text-soft">Otkrivamo: <strong className="text-text">{q.revealed_item}</strong></p>}
        <div className="flex-1" />

        {!result && <AnswerInput q={cur.question} busy={busy} onSubmit={submit} />}
        {error && cur && <p role="alert" className="text-[14px] text-red-text">{error}</p>}

        {result && (
          <div className="flex flex-col gap-3">
            <div className={`card flex flex-col gap-2.5 border ${result.verdict === 'correct' ? 'animate-pop border-ok/40' : result.verdict === 'partial' ? 'animate-pop border-warn/40' : 'animate-shake border-red/40'}`}>
              <div className="flex items-center gap-3">
                {style === 'penalty' ? (
                  <span aria-hidden className="animate-goal text-[34px] leading-none">{result.verdict === 'correct' ? '⚽' : '🧤'}</span>
                ) : (
                  <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[18px] font-bold text-bg ${UI[result.verdict].tile}`}>{UI[result.verdict].icon}</span>
                )}
                <span className="flex flex-1 flex-col">
                  <span className={`text-[18px] font-bold ${UI[result.verdict].color}`}>
                    {style === 'penalty' ? (result.verdict === 'correct' ? 'GOL!' : result.timedOut ? 'Isteklo vrijeme – obranio' : 'Obranio!') : style === 'survival' && result.verdict !== 'correct' ? (result.timedOut ? 'Isteklo vrijeme – kraj niza' : 'Kraj niza') : result.timedOut ? 'Isteklo vrijeme' : UI[result.verdict].label}
                  </span>
                  {style === 'points' && <span className="text-[13px] text-muted">{result.points > 0 ? `+${result.points} bodova${result.verdict === 'correct' && result.points > 100 ? ' (s bonusom za brzinu)' : ''}` : 'bez bodova'}</span>}
                </span>
                {result.reason && !result.byAi && <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[13px] font-semibold text-text-soft">{result.reason}</span>}
              </div>
              <div className="border-t border-line pt-2.5">
                <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Točan odgovor</span>
                {q.list_items?.length && (q.format === 'Nabrajanje' || q.format === 'Damoklov mač') ? (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {q.list_items.map((it, idx) => (
                      <li key={idx} className={`rounded-full px-2.5 py-1 text-[14px] font-semibold ${result.listHits?.includes(idx) ? 'bg-ok/15 text-ok' : 'bg-surface-2 text-text'}`}>{result.listHits?.includes(idx) ? '✓ ' : ''}{it.answer}</li>
                    ))}
                  </ul>
                ) : q.format === 'Asocijacija' && q.list_items?.length ? (
                  <div className="mt-1.5 flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      {q.list_items.map((it, k) => (
                        <span key={k} className={`rounded-[10px] px-2.5 py-1.5 text-[14px] font-semibold ${result.colHits?.[k] ? 'bg-ok/15 text-ok' : 'bg-surface-2 text-text'}`}>{'ABCD'[k]} = {it.answer}</span>
                      ))}
                    </div>
                    <span className="h-display text-[22px]">{q.answer}</span>
                  </div>
                ) : (
                  <p className="h-display mt-0.5 text-[22px] leading-tight">{q.answer}</p>
                )}
              </div>
              {result.byAi && result.reason && <p className="text-[14px] leading-relaxed text-text-soft">✦ {result.reason}</p>}
              {q.explanation && <p className="text-[14px] leading-relaxed text-text-soft">{q.explanation}</p>}
            </div>
            <button type="button" autoFocus disabled={loading} aria-busy={loading} onClick={() => (result.finished ? setPhase('summary') : load(cur.index + 1))} className="btn-primary w-full animate-enter [animation-delay:120ms]">
              {loading ? <span className="inline-flex items-center gap-2"><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />Učitavam…</span> : result.finished ? 'Završi' : 'Sljedeće pitanje'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(to);
      return;
    }
    const start = performance.now();
    const dur = Math.min(1400, 500 + to * 2);
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n}</>;
}
