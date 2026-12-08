'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sixtyStart, sixtySubmit } from '@/app/(app)/igre/actions';

type Graded = { text: string; verdict: 'correct' | 'wrong'; reason?: string; canonical?: string };

/** 60 sekundi: zadatak, odbrojavanje, upis jedan po jedan (Enter), na kraju jedna AI provjera. */
export function SixtyFlow({ duelId, autoStart = false , solo = false}: { duelId: number; autoStart?: boolean ; solo?: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<'intro' | 'play' | 'grading' | 'done'>('intro');
  const [task, setTask] = useState<{ prompt: string; example: string | null } | null>(null);
  const [items, setItems] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [left, setLeft] = useState(60000);
  const [result, setResult] = useState<{ graded: Graded[]; score: number } | null>(null);
  const [error, setError] = useState('');
  const deadline = useRef(0);
  const itemsRef = useRef<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const sent = useRef(false);

  const finish = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    inputRef.current?.blur(); // kraj: sad se tipkovnica smije zatvoriti
    setPhase('grading');
    const pendingText = inputRef.current?.value.trim();
    const all = pendingText ? [...itemsRef.current, pendingText] : itemsRef.current;
    try {
      const r = await sixtySubmit(duelId, all);
      if ('error' in r && r.error) {
        router.replace(`/igre/${duelId}`);
        return;
      }
      setResult(r as { graded: Graded[]; score: number });
      setPhase('done');
      router.refresh(); // nove liste izazova i rezultata, bez zapamćenih starih
    } catch {
      sent.current = false;
      setError('Slanje nije uspjelo. Provjeri internet i probaj ponovno.');
      setPhase('play');
    }
  }, [duelId, router]);

  async function start() {
    setError('');
    const r = await sixtyStart(duelId);
    if (r.done) return router.replace(`/igre/${duelId}`);
    if (r.error || !r.task) return setError(r.error ?? 'Igra se nije mogla pokrenuti.');
    setTask(r.task);
    deadline.current = Date.now() + (r.remainingMs ?? 0);
    setLeft(r.remainingMs ?? 0);
    setPhase('play');
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  // uživo: odbrojavanje je već bilo u svlačionici, pa sat kreće odmah (oba igrača u istoj sekundi)
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart || autoStarted.current || phase !== 'intro') return;
    autoStarted.current = true;
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, phase]);

  useEffect(() => {
    if (phase !== 'play') return;
    const t = setInterval(() => {
      const l = Math.max(0, deadline.current - Date.now());
      setLeft(l);
      if (l <= 0) {
        clearInterval(t);
        finish();
      }
    }, 200);
    return () => clearInterval(t);
  }, [phase, finish]);

  function add(e: React.FormEvent) {
    e.preventDefault();
    // tipkovnica ostaje otvorena: fokus se vraća odmah, još unutar dodira (inače ga mobitel ugasi)
    inputRef.current?.focus();
    const v = text.trim();
    if (!v || itemsRef.current.some((x) => x.toLowerCase() === v.toLowerCase())) return setText('');
    itemsRef.current = [...itemsRef.current, v].slice(0, 40);
    setItems(itemsRef.current);
    setText('');
  }

  const secs = Math.ceil(left / 1000);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-6 px-6 pb-8 pt-6">
      {phase === 'intro' && autoStart && !error && (
        <div className="flex flex-1 items-center justify-center"><span aria-label="Učitavam" className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" /></div>
      )}
      {phase === 'intro' && (!autoStart || error) && (
        <div className="flex flex-1 flex-col">
          <Link href={solo ? '/igre' : `/igre/${duelId}`} className="w-fit text-[14px] text-muted hover:text-text">← Natrag</Link>
          <div className="flex flex-1 flex-col justify-center gap-8 py-10">
            <div className="flex flex-col gap-3">
              <span className="eyebrow">⏱ 60 sekundi</span>
              <h1 className="h-display text-[34px] leading-[1.05]">Jedna minuta. Nabroji što više.</h1>
            </div>
            <ul className="flex flex-col gap-3.5">
              {['Kad kreneš, dobiješ zadatak i sat počinje.', 'Upiši pojam i pritisni Enter – pa sljedeći. Ne gubi vrijeme na pravopis.', 'Na kraju sudac provjeri sve: točno +1, netočno −1. Nemoj nabrajati nasumce!'].map((r, i) => (
                <li key={i} className="flex animate-enter items-start gap-3 text-[16px] leading-snug text-text-soft" style={{ animationDelay: `${i * 70}ms` }}>
                  <span aria-hidden className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red/15 text-[12px] font-bold text-red-text">{i + 1}</span>
                  {r}
                </li>
              ))}
            </ul>
            {error && <p role="alert" className="text-[15px] text-red-text">{error}</p>}
          </div>
          <button type="button" onClick={start} className="btn-primary w-full text-[17px]">Kreni – sat počinje</button>
        </div>
      )}

      {phase === 'play' && task && (
        <>
          <header className="flex items-center gap-4">
            <Ring frac={left / 60000} secs={secs} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Zadatak</span>
              <h1 className="h-display text-[21px] leading-snug">{task.prompt}</h1>
              {task.example && <p className="text-[13px] text-muted">{task.example}</p>}
            </div>
          </header>
          <form onSubmit={add} className="flex gap-2">
            <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Upiši i Enter" className="field min-h-[56px] flex-1 bg-surface text-[17px]" aria-label="Pojam" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="send" />
            <button className="btn-primary w-14 px-0 text-[24px]" aria-label="Dodaj" onPointerDown={(e) => e.preventDefault()}>+</button>
          </form>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Upisano</span>
            <span className="h-display text-[20px] tabular-nums">{items.length}</span>
          </div>
          <ul className="flex flex-wrap gap-2" aria-live="polite">
            {items.map((it, i) => <li key={i} className="animate-pop rounded-full bg-surface px-3.5 py-1.5 text-[15px] font-semibold">{it}</li>)}
            {!items.length && <li className="text-[14px] text-muted">Prvi pojam? Brzo!</li>}
          </ul>
          <div className="flex-1" />
          {error && <p role="alert" className="text-[14px] text-red-text">{error}</p>}
          <button type="button" onClick={finish} className="btn-ghost">Gotov sam – predaj ({items.length})</button>
        </>
      )}

      {phase === 'grading' && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span aria-hidden className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" />
          <p className="text-[16px] text-text-soft">Sudac provjerava…</p>
        </div>
      )}

      {phase === 'done' && result && (
        <div className="flex flex-col gap-6 pt-6">
          <div className="flex flex-col items-center gap-1 text-center">
            <span className="eyebrow">⏱ Vrijeme!</span>
            <span className="h-display animate-pop text-[88px] leading-none">{result.score}</span>
            <span className="text-[15px] text-muted">{(() => { const ok = result.graded.filter((g) => g.verdict === 'correct').length; const bad = result.graded.filter((g) => g.verdict !== 'correct' && !/ponovljen|nije provjereno/i.test(g.reason ?? '')).length; return bad ? `bodova · ${ok} točno − ${bad} netočno` : `bodova · ${ok} točno`; })()}</span>
          </div>
          <ul className="flex flex-wrap justify-center gap-2">
            {result.graded.map((g, i) => (
              <li key={i} className={`animate-pop rounded-full px-3.5 py-1.5 text-[15px] font-semibold ${g.verdict === 'correct' ? 'bg-ok/15 text-ok' : 'bg-surface text-muted line-through'}`} style={{ animationDelay: `${i * 60}ms` }} title={g.verdict !== 'correct' ? g.reason : g.canonical}>
                {g.verdict === 'correct' ? '✓ ' : ''}{g.text}
              </li>
            ))}
            {!result.graded.length && <li className="text-muted">Ništa upisano.</li>}
          </ul>
          {result.graded.some((g) => g.verdict !== 'correct' && g.reason) && (
            <ul className="card flex flex-col gap-1.5 text-[13px] text-muted">
              {result.graded.filter((g) => g.verdict !== 'correct' && g.reason).map((g, i) => <li key={i}><strong className="text-text-soft">{g.text}</strong> – {g.reason}</li>)}
            </ul>
          )}
          {solo ? (
            <div className="flex flex-col gap-2.5">
              <Link href="/igre" replace className="btn-primary">Natrag na igre</Link>
              <p className="text-center text-[13px] text-muted">Želiš izazvati nekoga na istu temu? Odaberi je u Igrama → 60 sekundi.</p>
            </div>
          ) : <Link href={`/igre/${duelId}`} replace className="btn-primary">Rezultat dvoboja</Link>}
        </div>
      )}
    </div>
  );
}

/** Kružni sat: zelen → žut → crven. */
function Ring({ frac, secs }: { frac: number; secs: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const color = frac < 0.17 ? 'var(--color-red)' : frac < 0.5 ? 'var(--color-warn)' : 'var(--color-ok)';
  return (
    <span className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center" role="timer" aria-label={`Još ${secs} sekundi`}>
      <svg aria-hidden width="76" height="76" viewBox="0 0 76 76" className="-rotate-90">
        <circle cx="38" cy="38" r={r} fill="none" stroke="var(--color-line)" strokeWidth="7" />
        <circle cx="38" cy="38" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: 'stroke-dashoffset 200ms linear, stroke 300ms' }} />
      </svg>
      <span className={`h-display absolute text-[24px] tabular-nums ${secs <= 10 ? 'animate-pulse text-red-text' : ''}`}>{secs}</span>
    </span>
  );
}
