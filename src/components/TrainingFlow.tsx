'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { judgeAnswer, recordResult } from '@/app/(app)/trening/actions';
import { localCheck, verdictToResult, type Verdict } from '@/lib/check';
import type { Question } from '@/lib/data';
import { isListFormat } from '@/lib/topics';
import { FlagQuestion } from './FlagQuestion';

type Q = Question & { reason?: string };

type Outcome = { verdict: Verdict; typed: string; reason?: string; byAi?: boolean; listHits?: number[]; skipped?: boolean };

const VERDICT_UI: Record<Verdict, { label: string; color: string; seg: string; icon: string }> = {
  correct: { label: 'Točno', color: 'text-ok', seg: 'bg-ok', icon: '✓' },
  partial: { label: 'Napola', color: 'text-warn', seg: 'bg-warn', icon: '½' },
  wrong: { label: 'Netočno', color: 'text-red-text', seg: 'bg-red', icon: '✗' },
};

function sourceHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function TrainingFlow({ questions, moreHref }: { questions: Q[]; moreHref?: string }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'ask' | 'judging' | 'answer' | 'done'>(questions.length ? 'ask' : 'done');
  const [typed, setTyped] = useState('');
  const [outcomes, setOutcomes] = useState<(Outcome | undefined)[]>([]);
  const [learned, setLearned] = useState(0);
  const [saveError, setSaveError] = useState(false);
  const pending = useRef<Promise<unknown>[]>([]);
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const q = questions[i];
  const total = questions.length;
  const list = !!q && isListFormat(q.format) && !!q.list_items?.length;
  const current = outcomes[i];

  useEffect(() => {
    // Na mobitelu ne otvaramo tipkovnicu sami – prvo se pročita pitanje. Na računalu fokus štedi klik.
    if (phase === 'ask') {
      window.scrollTo({ top: 0 });
      if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
    }
    if (phase === 'answer') nextRef.current?.focus();
  }, [phase, i]);

  /** Spremanje ide u pozadini – korisnik odmah ide dalje. */
  function save(question: Q, o: Outcome) {
    const run = async (attempt = 0): Promise<void> => {
      try {
        const r = await recordResult({ questionId: question.id, result: verdictToResult(o.verdict), typed: o.typed, autoVerdict: o.verdict });
        if (r.learnedNow) setLearned((n) => n + 1);
      } catch {
        if (attempt < 2) return run(attempt + 1);
        setSaveError(true);
      }
    };
    pending.current.push(run());
  }

  function finish(o: Outcome) {
    setOutcomes((prev) => {
      const next = [...prev];
      next[i] = o;
      return next;
    });
    save(q, o);
    setPhase('answer');
  }

  async function submit(value = typed) {
    const text = value.trim();
    if (!text) return finish({ verdict: 'wrong', typed: '', skipped: true });
    const local = localCheck(q, text);
    if (!local.needsJudge) return finish({ verdict: local.verdict, typed: text, reason: local.reason, listHits: local.listHits });
    setPhase('judging');
    try {
      const r = await judgeAnswer(q.id, text);
      finish({ verdict: r.verdict, typed: text, reason: r.reason, byAi: r.byAi, listHits: r.listHits });
    } catch {
      finish({ verdict: local.verdict, typed: text, reason: local.reason, listHits: local.listHits });
    }
  }

  function next() {
    setTyped('');
    if (i + 1 >= total) return end();
    setI(i + 1);
    setPhase('ask');
  }

  async function end() {
    if (!outcomes.some(Boolean)) {
      router.push('/');
      return;
    }
    setPhase('done');
    await Promise.allSettled(pending.current);
  }

  const answered = outcomes.filter(Boolean) as Outcome[];
  const correct = answered.filter((o) => o.verdict === 'correct').length;
  const missed = answered.filter((o) => o.verdict === 'wrong').length;

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-6 px-6 pb-8 pt-4">
      <header className="sticky top-0 z-10 -mx-6 flex flex-col gap-3 bg-bg/95 px-6 pb-3 pt-2 backdrop-blur">
        <div className="flex items-center justify-between">
          <span className="h-display text-[18px]">
            {phase === 'done' ? 'Gotovo' : <>Pitanje {i + 1} <span className="text-muted">/ {total}</span></>}
          </span>
          {phase !== 'done' && (
            <button type="button" onClick={end} className="min-h-11 rounded-full px-4 text-[15px] font-semibold text-text-soft hover:bg-surface">
              Završi
            </button>
          )}
        </div>
        <div className="flex gap-1.5" role="progressbar" aria-valuenow={answered.length} aria-valuemin={0} aria-valuemax={total} aria-label="Napredak">
          {questions.map((_, idx) => {
            const o = outcomes[idx];
            const isCurrent = idx === i && phase !== 'done';
            return (
              <span key={idx} className={`relative h-2.5 flex-1 overflow-hidden rounded-full transition-colors duration-300 ${isCurrent && !o ? 'bg-text/80' : 'bg-line-strong'}`}>
                {o && <span className={`absolute inset-0 origin-left animate-fill rounded-full ${VERDICT_UI[o.verdict].seg}`} />}
              </span>
            );
          })}
        </div>
      </header>

      {phase !== 'done' && q && (
        <div key={q.id} className="flex flex-1 animate-enter flex-col gap-5">
          <div className="flex flex-wrap gap-2">
            {q.topics.slice(0, 2).map((t) => (
              <span key={t} className="chip">{t}</span>
            ))}
            {q.format !== 'Otvoreno' && <span className="chip text-muted">{q.format}</span>}
          </div>

          <h1 className="h-display whitespace-pre-line text-[24px] leading-snug text-pretty md:text-[28px]">{q.prompt}</h1>
          {q.revealed_item && <p className="text-[15px] text-text-soft">{q.revealed_item.includes(',') ? 'Otkrivamo' : 'Otkrivamo jednog'}: <strong className="text-text">{q.revealed_item}</strong></p>}
          {q.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.image_url} alt="Slika uz pitanje" className="max-h-[320px] w-full rounded-[18px] bg-surface object-cover" />
          )}

          <div className="flex-1" />

          {(phase === 'ask' || phase === 'judging') && (
            q.format === 'ABC' && q.options ? (
              <div className="stagger grid gap-2.5">
                {q.options.map((o, idx) => (
                  <button key={idx} type="button" disabled={phase === 'judging'} onClick={() => submit('ABCDEFGH'[idx])} className="btn-ghost justify-start text-left">{o}</button>
                ))}
                <button type="button" onClick={() => submit('')} className="btn min-h-12 text-[15px] font-semibold text-muted">Ne znam</button>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex flex-col gap-3">
                {list ? (
                  <textarea ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} rows={4} placeholder="Upiši stavke, svaku u svoj red ili odvojene zarezom" className="field bg-surface" aria-label="Tvoj odgovor" disabled={phase === 'judging'} />
                ) : (
                  <input ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Tvoj odgovor" className="field min-h-[54px] bg-surface" aria-label="Tvoj odgovor" autoComplete="off" autoCapitalize="words" enterKeyHint="send" disabled={phase === 'judging'} />
                )}
                <div className="grid grid-cols-[1fr_2fr] gap-2.5">
                  <button type="button" disabled={phase === 'judging'} onClick={() => submit('')} className="btn-ghost px-2">Ne znam</button>
                  <button type="submit" disabled={phase === 'judging' || !typed.trim()} className="btn-primary">{phase === 'judging' ? (<><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />Provjeravam…</>) : 'Provjeri'}</button>
                </div>
              </form>
            )
          )}

          {phase === 'answer' && current && (
            <div className="flex flex-col gap-4">
              <div className={`card flex flex-col gap-2 border ${current.verdict === 'correct' ? 'border-ok/40 animate-pop' : current.verdict === 'partial' ? 'border-warn/40 animate-pop' : 'border-red/40 animate-shake'}`}>
                <span className={`flex items-center gap-2 text-[17px] font-bold ${VERDICT_UI[current.verdict].color}`}>
                  <span aria-hidden>{VERDICT_UI[current.verdict].icon}</span>
                  {current.skipped ? 'Preskočeno' : VERDICT_UI[current.verdict].label}
                  {current.reason && !current.byAi && (
                    <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[13px] font-semibold text-text-soft">{current.reason}</span>
                  )}
                </span>
                {list ? (
                  <ul className="flex flex-col gap-1">
                    {q.list_items!.map((it, idx) => {
                      const hit = current.listHits?.includes(idx);
                      return (
                        <li key={idx} className={`text-[17px] font-semibold ${hit ? 'text-ok' : 'text-text'}`}>{hit ? '✓ ' : ''}{it.answer}</li>
                      );
                    })}
                  </ul>
                ) : (
                  <span className="h-display text-[24px] text-text">{q.answer}</span>
                )}
                {current.typed && !list && q.format !== 'ABC' && (current.verdict !== 'correct' || current.byAi) && (
                  <span className="text-[14px] text-muted">Ti si upisao: <span className="text-text-soft">{current.typed}</span></span>
                )}
                {current.byAi && current.reason && (
                  <div className="flex gap-2.5 rounded-[12px] bg-surface-2/70 px-3 py-2.5">
                    <span aria-hidden className="mt-px text-[13px] text-muted">✦</span>
                    <p className="text-[14px] leading-relaxed text-text-soft">
                      <span className="sr-only">Obrazloženje AI suca: </span>
                      {current.reason.charAt(0).toUpperCase() + current.reason.slice(1)}
                    </p>
                  </div>
                )}
                {q.explanation && <p className="text-[15px] leading-relaxed text-text-soft">{q.explanation}</p>}
                {q.source_url && (
                  <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="flex min-h-9 items-center gap-1.5 text-[13px] font-semibold">
                    Izvor: {q.source_label || sourceHost(q.source_url)}
                    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
                  </a>
                )}
                <FlagQuestion key={q.id} questionId={q.id} />
              </div>
              <button ref={nextRef} type="button" onClick={next} className="btn-primary w-full animate-enter [animation-delay:120ms]">
                {i + 1 >= total ? 'Završi trening' : 'Dalje'}
              </button>
            </div>
          )}
        </div>
      )}

      {phase === 'done' && (
        <div className="flex flex-col justify-center gap-6 pt-6 text-center">
          {total === 0 ? (
            <>
              <span className="eyebrow">Sve čisto</span>
              <p className="text-[17px] leading-relaxed text-text-soft">Za sada nema pitanja za tebe ovdje. Vrati se sutra ili probaj drugu temu.</p>
            </>
          ) : (
            <>
              <span className="eyebrow">Trening gotov</span>
              <span className="h-display animate-pop text-[64px] leading-none"><CountUp to={correct} /> / {answered.length}</span>
              <p className="text-[16px] leading-relaxed text-text-soft">
                {learned > 0 ? `+${learned} ${learned === 1 ? 'pitanje ti je' : 'pitanja su ti'} sada naučena. ` : ''}
                {missed > 0 ? `${missed} promašen${missed === 1 ? 'o se vraća' : 'a se vraćaju'} sutra, bez stresa.` : 'Ništa promašeno, odlično.'}
              </p>
              {saveError && <p className="text-[14px] text-warn">Neki odgovori se nisu spremili. Provjeri internet.</p>}
            </>
          )}
          <div className="mt-2 flex flex-col gap-2.5">
            <Link href="/" className="btn-primary">Natrag na početnu</Link>
            {moreHref && <Link href={moreHref} className="btn min-h-12 text-[15px] font-semibold text-red-text">Još 10 pitanja</Link>}
          </div>
        </div>
      )}

      {phase === 'done' && answered.length > 0 && (
        <section aria-label="Pregled pitanja" className="flex flex-col gap-3 pt-4">
          <h2 className="text-[17px] font-semibold">Pregled pitanja</h2>
          <ol className="stagger flex flex-col gap-2.5">
            {questions.map((question, idx) => {
              const o = outcomes[idx];
              if (!o) return null;
              const ui = VERDICT_UI[o.verdict];
              return (
                <li key={question.id} className="card flex gap-3 p-4">
                  <span aria-hidden className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-bg ${ui.seg}`}>{ui.icon}</span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="sr-only">{o.skipped ? 'Preskočeno' : ui.label}:</span>
                    <p className="line-clamp-3 whitespace-pre-line text-[14px] leading-snug text-text-soft">{question.prompt}</p>
                    <p className="text-[15px] font-semibold text-text">{question.answer}</p>
                    {o.typed && o.verdict !== 'correct' && question.format !== 'ABC' && (
                      <p className="text-[13px] text-muted">Ti: {o.typed}</p>
                    )}
                    {o.skipped && <p className="text-[13px] text-muted">Ne znam</p>}
                    {question.source_url && (
                      <a href={question.source_url} target="_blank" rel="noopener noreferrer" className="flex w-fit min-h-8 items-center gap-1.5 text-[13px] font-semibold">
                        Izvor: {question.source_label || sourceHost(question.source_url)}
                        <svg aria-hidden width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

/** Broj koji se odbroji od 0 do rezultata. */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setN(to);
      return;
    }
    const start = performance.now();
    const dur = 600 + to * 40;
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
