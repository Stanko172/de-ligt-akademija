'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sixtyStart, sixtySubmit } from '@/app/(app)/igre/actions';

type Graded = { text: string; verdict: 'correct' | 'wrong'; reason?: string; canonical?: string };

/** 60 sekundi: zadatak, odbrojavanje, upis jedan po jedan (Enter), na kraju jedna AI provjera. */
export function SixtyFlow({ duelId }: { duelId: number }) {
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
    const v = text.trim();
    if (!v || itemsRef.current.some((x) => x.toLowerCase() === v.toLowerCase())) return setText('');
    itemsRef.current = [...itemsRef.current, v].slice(0, 40);
    setItems(itemsRef.current);
    setText('');
  }

  const secs = Math.ceil(left / 1000);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-6 px-6 pb-8 pt-6">
      {phase === 'intro' && (
        <div className="flex flex-1 flex-col justify-center gap-6 text-center">
          <span className="eyebrow">⏱ 60 sekundi</span>
          <h1 className="h-display text-[30px] leading-tight">Spreman?</h1>
          <p className="text-[16px] leading-relaxed text-text-soft">Dobit ćeš zadatak i 60 sekundi. Upisuj pojam po pojam i pritisni Enter. Na kraju AI provjeri sve odjednom – broji se samo točno.</p>
          {error && <p role="alert" className="text-[15px] text-red-text">{error}</p>}
          <button type="button" onClick={start} className="btn-primary">Kreni – sat počinje</button>
          <Link href={`/igre/${duelId}`} className="text-[14px] text-muted">Natrag</Link>
        </div>
      )}

      {phase === 'play' && task && (
        <>
          <header className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="eyebrow">⏱ 60 sekundi</span>
              <span className={`h-display text-[32px] leading-none tabular-nums ${secs <= 10 ? 'text-red-text' : ''}`} role="timer" aria-label={`Još ${secs} sekundi`}>{secs}</span>
            </div>
            <span className="relative h-2 overflow-hidden rounded-full bg-line" aria-hidden>
              <span className={`absolute inset-y-0 left-0 rounded-full ${secs <= 10 ? 'bg-red' : 'bg-text-soft'}`} style={{ width: `${(left / 60000) * 100}%` }} />
            </span>
            <h1 className="h-display text-[24px] leading-snug">{task.prompt}</h1>
            {task.example && <p className="text-[14px] text-muted">{task.example}</p>}
          </header>
          <form onSubmit={add} className="flex gap-2">
            <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Upiši i Enter" className="field min-h-[54px] flex-1 bg-surface" aria-label="Pojam" autoComplete="off" autoCapitalize="words" enterKeyHint="enter" />
            <button className="btn-primary px-5" aria-label="Dodaj">+</button>
          </form>
          <ul className="flex flex-wrap gap-2" aria-live="polite">
            {items.map((it, i) => <li key={i} className="chip animate-enter">{it}</li>)}
          </ul>
          <div className="flex-1" />
          {error && <p role="alert" className="text-[14px] text-red-text">{error}</p>}
          <button type="button" onClick={finish} className="btn-ghost">Gotov sam ({items.length})</button>
        </>
      )}

      {phase === 'grading' && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span aria-hidden className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" />
          <p className="text-[16px] text-text-soft">Sudac provjerava…</p>
        </div>
      )}

      {phase === 'done' && result && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="eyebrow">Gotovo</span>
            <span className="h-display animate-pop text-[64px] leading-none">{result.score}</span>
            <span className="text-[15px] text-text-soft">točnih od {result.graded.length} upisanih</span>
          </div>
          <ul className="card flex flex-col gap-1.5">
            {result.graded.map((g, i) => (
              <li key={i} className={`text-[15px] ${g.verdict === 'correct' ? 'text-ok' : 'text-muted'}`}>
                {g.verdict === 'correct' ? '✓' : '✗'} {g.text}
                {g.verdict === 'correct' && g.canonical && g.canonical.toLowerCase() !== g.text.toLowerCase() && <span className="text-[12px] text-muted"> ({g.canonical})</span>}
                {g.verdict !== 'correct' && g.reason && <span className="text-[12px]"> – {g.reason}</span>}
              </li>
            ))}
            {!result.graded.length && <li className="text-muted">Ništa upisano.</li>}
          </ul>
          <Link href={`/igre/${duelId}`} className="btn-primary">Rezultat dvoboja</Link>
        </div>
      )}
    </div>
  );
}
