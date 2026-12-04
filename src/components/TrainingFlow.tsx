'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { checkAnswer, recordResult, type CheckResponse } from '@/app/(app)/trening/actions';
import type { Question } from '@/lib/data';
import type { Result } from '@/lib/srs';
import { isListFormat } from '@/lib/topics';

type Q = Question & { reason?: string };

const VERDICT_TEXT: Record<CheckResponse['verdict'], string> = {
  correct: 'Točno',
  partial: 'Napola',
  wrong: 'Netočno',
};

const RESULT_LABEL: Record<Result, string> = { nisam: 'Nisam', napola: 'Napola', znao: 'Znao sam' };

function sourceHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function TrainingFlow({ questions, closeHref = '/', moreHref }: { questions: Q[]; closeHref?: string; moreHref?: string }) {
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'ask' | 'answer' | 'done'>(questions.length ? 'ask' : 'done');
  const [typed, setTyped] = useState('');
  const [check, setCheck] = useState<CheckResponse | null>(null);
  const [score, setScore] = useState({ znao: 0, napola: 0, nisam: 0, learned: 0 });
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const q = questions[i];
  const total = questions.length;
  const list = q && isListFormat(q.format) && !!q.list_items?.length;

  function doCheck(value = typed) {
    if (!value.trim()) {
      setPhase('answer');
      return;
    }
    setError(null);
    start(async () => {
      try {
        setCheck(await checkAnswer(q.id, value));
      } catch {
        setError('Provjera nije uspjela, ocijeni se sam.');
      }
      setPhase('answer');
    });
  }

  function rate(result: Result) {
    setError(null);
    start(async () => {
      try {
        const r = await recordResult({ questionId: q.id, result, typed, autoVerdict: check?.verdict });
        setScore((s) => ({ ...s, [result]: s[result] + 1, learned: s.learned + (r.learnedNow ? 1 : 0) }));
        setTyped('');
        setCheck(null);
        if (i + 1 >= total) setPhase('done');
        else {
          setI(i + 1);
          setPhase('ask');
        }
      } catch {
        setError('Spremanje nije uspjelo. Provjeri internet i probaj opet.');
      }
    });
  }

  const progress = phase === 'done' ? 100 : Math.round((i / Math.max(total, 1)) * 100);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-6 px-6 pb-8 pt-7">
      <header className="flex items-center gap-3.5">
        <Link href={closeHref} aria-label="Zatvori trening" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-text">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </Link>
        <div className="h-1.5 flex-1 rounded-full bg-line" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-1.5 rounded-full bg-red transition-[width]" style={{ width: `${progress}%` }} />
        </div>
        <span className="min-w-10 text-right text-[14px] text-muted">{phase === 'done' ? `${total}/${total}` : `${i + 1}/${total}`}</span>
      </header>

      {phase !== 'done' && q && (
        <div className="flex flex-1 flex-col gap-5">
          <div className="flex flex-wrap gap-2">
            {q.topics.slice(0, 2).map((t) => (
              <span key={t} className="chip">{t}</span>
            ))}
            {q.format !== 'Otvoreno' && <span className="chip text-muted">{q.format}</span>}
          </div>

          <h1 className="h-display whitespace-pre-line text-[24px] leading-snug text-pretty md:text-[28px]">{q.prompt}</h1>
          {q.revealed_item && <p className="text-[15px] text-text-soft">Otkrivamo jednog: <strong className="text-text">{q.revealed_item}</strong></p>}
          {q.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.image_url} alt="Slika uz pitanje" className="max-h-[320px] w-full rounded-[18px] bg-surface object-cover" />
          )}

          <div className="flex-1" />

          {phase === 'ask' && (
            <div className="flex flex-col gap-3">
              {q.format === 'ABC' && q.options ? (
                <div className="grid gap-2.5">
                  {q.options.map((o, idx) => (
                    <button key={idx} type="button" disabled={pending} onClick={() => { const v = 'ABCDEFGH'[idx]; setTyped(v); doCheck(v); }}
                      className="btn-ghost justify-start text-left">{o}</button>
                  ))}
                </div>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); doCheck(); }} className="flex flex-col gap-3">
                  {list ? (
                    <textarea value={typed} onChange={(e) => setTyped(e.target.value)} rows={4} placeholder="Upiši stavke, svaku u svoj red" className="field bg-surface" aria-label="Tvoj odgovor" />
                  ) : (
                    <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Upiši odgovor (ne moraš)" className="field min-h-[54px] bg-surface" aria-label="Tvoj odgovor" autoComplete="off" />
                  )}
                  <button type="submit" disabled={pending} className="btn-primary w-full">
                    {pending ? 'Provjeravam…' : typed.trim() ? 'Provjeri' : 'Prikaži odgovor'}
                  </button>
                </form>
              )}
            </div>
          )}

          {phase === 'answer' && (
            <div className="flex flex-col gap-4">
              <div className="card flex flex-col gap-2">
                {check && (
                  <span className={`text-[14px] font-semibold ${check.verdict === 'correct' ? 'text-ok' : check.verdict === 'partial' ? 'text-warn' : 'text-muted'}`}>
                    {VERDICT_TEXT[check.verdict]}{check.reason ? ` · ${check.reason}` : ''}
                  </span>
                )}
                {list ? (
                  <ul className="flex flex-col gap-1">
                    {q.list_items!.map((it, idx) => {
                      const hit = check?.listHits?.includes(idx);
                      return (
                        <li key={idx} className={`text-[17px] font-semibold ${hit ? 'text-red-text' : 'text-text'}`}>
                          {hit ? '✓ ' : ''}{it.answer}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <span className="h-display text-[24px] text-red-text">{q.answer}</span>
                )}
                {typed && !list && q.format !== 'ABC' && <span className="text-[14px] text-muted">Ti si upisao: {typed}</span>}
                {q.explanation && <p className="text-[15px] leading-relaxed text-text-soft">{q.explanation}</p>}
                {q.source_url && (
                  <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="flex min-h-9 items-center gap-1.5 text-[13px] font-semibold">
                    Izvor: {q.source_label || sourceHost(q.source_url)}
                    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
                  </a>
                )}
              </div>
              <p className="text-[14px] text-muted">{check ? 'Prijedlog je označen, ali ti odlučuješ.' : 'Kako je prošlo?'}</p>
              <div className="grid grid-cols-3 gap-2.5">
                {(['nisam', 'napola', 'znao'] as Result[]).map((r) => {
                  const primary = check ? check.suggestion === r : r === 'znao';
                  return (
                    <button key={r} type="button" disabled={pending} onClick={() => rate(r)} className={`${primary ? 'btn-primary' : 'btn-ghost'} px-2 text-[15px]`}>
                      {RESULT_LABEL[r]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-[14px] text-red-text">{error}</p>}
        </div>
      )}

      {phase === 'done' && (
        <div className="flex flex-1 flex-col justify-center gap-6 text-center">
          {total === 0 ? (
            <>
              <span className="eyebrow">Sve čisto</span>
              <p className="text-[17px] leading-relaxed text-text-soft">Za sada nema pitanja za tebe ovdje. Vrati se sutra ili probaj drugu temu.</p>
            </>
          ) : (
            <>
              <span className="eyebrow">Trening gotov</span>
              <span className="h-display text-[64px] leading-none">{score.znao} / {total}</span>
              <p className="text-[16px] leading-relaxed text-text-soft">
                {score.learned > 0 ? `+${score.learned} ${score.learned === 1 ? 'pitanje ti je' : 'pitanja su ti'} sada naučena. ` : ''}
                {score.nisam > 0 ? `${score.nisam} promašen${score.nisam === 1 ? 'o se vraća' : 'a se vraćaju'} sutra, bez stresa.` : 'Ništa promašeno, odlično.'}
              </p>
            </>
          )}
          <div className="mt-2 flex flex-col gap-2.5">
            <Link href="/" className="btn-primary">Natrag na početnu</Link>
            {moreHref && <Link href={moreHref} className="btn min-h-12 text-[15px] font-semibold text-red-text">Još 10 pitanja</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
