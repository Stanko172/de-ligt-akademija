'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { judgeAnswer, recordResult } from '@/app/(app)/trening/actions';
import { localCheck, verdictToResult, type Verdict } from '@/lib/check';
import type { Question } from '@/lib/data';
import { isListFormat } from '@/lib/topics';
import { FlagQuestion } from './FlagQuestion';
import { checkText } from '@/lib/answers';
import { assocColumns, QuestionBody, revealedItems } from './QuestionBody';

type Q = Question & { reason?: string };

type Outcome = { verdict: Verdict; typed: string; reason?: string; byAi?: boolean; listHits?: number[]; skipped?: boolean; colHits?: boolean[] };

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
  const [slots, setSlots] = useState<string[]>([]);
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
  // asocijacija: 4 stupca s rješenjima (list_items) + konačno rješenje (answer)
  const assoc = !!q && q.format === 'Asocijacija' && (q.list_items?.length ?? 0) >= 2 && assocColumns(q.prompt).length === q.list_items!.length;
  // kućice za odgovor: postava = jedna po skrivenom igraču (s brojem dresa), nabrajanje = jedna po stavki koju treba pogoditi
  const slotLabels: string[] = !q
    ? []
    : q.format === 'Postava' && q.lineup?.players?.some((p) => p.hidden)
      ? q.lineup.players.filter((p) => p.hidden).map((p) => (p.number ? `#${p.number}` : '?'))
      : list
        ? Array.from({ length: Math.max(1, q.list_items!.length - revealedItems(q.revealed_item).length) }, (_, k) => `${k + 1}.`)
        : assoc
          ? [...q.list_items!.map((_, k) => `${'ABCD'[k]} =`), 'Konačno']
          : [];
  const useSlots = slotLabels.length > 0 && slotLabels.length <= 14;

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

  async function submitSlots() {
    if (!slots.some((v) => v?.trim())) return submit('');
    if (!assoc) return submit(slots.filter((v) => v?.trim()).join('\n'));
    const cols = q.list_items!.map((it, k) => checkText(slots[k] ?? '', it.answer, it.accepted ?? []).verdict === 'correct');
    const final = (slots[q.list_items!.length] ?? '').trim();
    const typedAll = [...q.list_items!.map((_, k) => `${'ABCD'[k]}: ${slots[k] ?? ''}`), `Konačno: ${final}`].join(' | ');
    const colsOk = cols.filter(Boolean).length;
    const combine = (finalVerdict: Verdict, extra: Partial<Outcome> = {}) =>
      finish({
        verdict: finalVerdict === 'correct' ? 'correct' : colsOk >= 2 || finalVerdict === 'partial' ? 'partial' : 'wrong',
        typed: typedAll,
        reason: `${colsOk}/${cols.length} stupca${finalVerdict === 'correct' ? ' + konačno' : ''}`,
        colHits: cols,
        ...extra,
      });
    if (!final) return combine('wrong');
    const local = localCheck(q, final);
    if (!local.needsJudge) return combine(local.verdict);
    setPhase('judging');
    try {
      const r = await judgeAnswer(q.id, final);
      combine(r.verdict, { byAi: r.byAi, reason: r.byAi ? r.reason : undefined });
    } catch {
      combine(local.verdict);
    }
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
    setSlots([]);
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

          <QuestionBody q={q} reveal={phase === 'answer'} hits={current?.listHits?.map((n) => q.list_items?.[n]?.answer ?? '')} />
          {q.revealed_item && !list && <p className="text-[15px] text-text-soft">Otkrivamo: <strong className="text-text">{q.revealed_item}</strong></p>}

          <div className="flex-1" />

          {(phase === 'ask' || phase === 'judging') && (
            q.format === 'ABC' && q.options ? (
              <div className="stagger grid gap-2.5">
                {q.options.map((o, idx) => (
                  <button key={idx} type="button" disabled={phase === 'judging'} onClick={() => submit('ABCDEFGH'[idx])} className="btn-ghost min-h-14 justify-start gap-3 text-left">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[14px] font-bold text-red-text">{'ABCDEFGH'[idx]}</span>
                    <span className="text-[16px] font-semibold">{o.replace(/^[A-H]\)\s*/, '')}</span>
                  </button>
                ))}
                <button type="button" onClick={() => submit('')} className="btn min-h-12 text-[15px] font-semibold text-muted">Ne znam</button>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); if (useSlots) submitSlots(); else submit(); }} className="flex flex-col gap-3">
                {useSlots ? (
                  <div className={`grid gap-2 ${assoc ? 'grid-cols-2' : slotLabels.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : ''}`}>
                    {slotLabels.map((label, k) => {
                      const isFinal = assoc && k === slotLabels.length - 1;
                      return (
                        <label key={k} className={`flex min-h-[50px] items-center gap-2 rounded-[14px] border border-line-strong bg-surface pl-2.5 pr-1 focus-within:border-red-text ${isFinal ? 'col-span-2 border-red/50' : ''}`}>
                          <span className={`flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full px-1.5 text-[13px] font-bold tabular-nums ${isFinal ? 'bg-red/25 text-red-text' : 'bg-surface-2 text-text-soft'}`}>{label}</span>
                          <input
                            ref={k === 0 ? inputRef : undefined}
                            value={slots[k] ?? ''}
                            onChange={(e) => setSlots((cur) => { const n = [...cur]; n[k] = e.target.value; return n; })}
                            placeholder={isFinal ? 'Konačno rješenje' : q.format === 'Postava' ? 'Igrač' : assoc ? 'Rješenje stupca' : 'Stavka'}
                            className="min-w-0 flex-1 bg-transparent py-2 text-[16px] outline-none placeholder:text-muted"
                            aria-label={isFinal ? 'Konačno rješenje' : `${label} odgovor`}
                            autoComplete="off"
                            autoCapitalize="words"
                            enterKeyHint={k === slotLabels.length - 1 ? 'send' : 'next'}
                            disabled={phase === 'judging'}
                          />
                        </label>
                      );
                    })}
                  </div>
                ) : list ? (
                  <textarea ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} rows={4} placeholder="Upiši stavke, svaku u svoj red ili odvojene zarezom" className="field bg-surface" aria-label="Tvoj odgovor" disabled={phase === 'judging'} />
                ) : (
                  <input ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Tvoj odgovor" className="field min-h-[54px] bg-surface" aria-label="Tvoj odgovor" autoComplete="off" autoCapitalize="words" enterKeyHint="send" disabled={phase === 'judging'} />
                )}
                <div className="grid grid-cols-[1fr_2fr] gap-2.5">
                  <button type="button" disabled={phase === 'judging'} onClick={() => submit('')} className="btn-ghost px-2">Ne znam</button>
                  <button type="submit" disabled={phase === 'judging' || (useSlots ? !slots.some((v) => v?.trim()) : !typed.trim())} className="btn-primary">{phase === 'judging' ? (<><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />Provjeravam…</>) : 'Provjeri'}</button>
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
                {assoc ? (
                  <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      {q.list_items!.map((it, k) => (
                        <span key={k} className={`rounded-[10px] px-2.5 py-1.5 text-[14px] font-semibold ${current.colHits?.[k] ? 'bg-ok/15 text-ok' : 'bg-surface-2 text-text'}`}>
                          {'ABCD'[k]} = {it.answer}
                        </span>
                      ))}
                    </div>
                    <span className="h-display text-[24px] text-text">{q.answer}</span>
                  </div>
                ) : list ? (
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
