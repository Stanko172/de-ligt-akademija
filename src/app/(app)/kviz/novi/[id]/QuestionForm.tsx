'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { KINDS } from '@/lib/kinds';
import { addQuestion, type QState } from '../../actions';

const FORMATS = [
  { v: 'Otvoreno', l: 'Otvoreno', i: '✍️', d: 'Upiši odgovor' },
  { v: 'ABC', l: 'ABC', i: '🔤', d: '4 ponuđena' },
  { v: 'Nabrajanje', l: 'Nabrajanje', i: '📋', d: 'Više stavki' },
  { v: 'Slika', l: 'Slika', i: '🖼️', d: 'Grb, karijera…' },
];

export function QuestionForm({ quizId }: { quizId: number }) {
  const [state, action, pending] = useActionState<QState, FormData>(addQuestion.bind(null, quizId), undefined);
  const [format, setFormat] = useState('Otvoreno');
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="card flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">1 · Kakvo pitanje?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FORMATS.map((f) => (
            <label key={f.v} className="flex cursor-pointer flex-col gap-1 rounded-[14px] border border-line-strong p-3 has-[:checked]:border-red-text has-[:checked]:bg-red/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-text">
              <input type="radio" name="format" value={f.v} checked={format === f.v} onChange={() => setFormat(f.v)} className="sr-only" />
              <span aria-hidden className="text-[20px]">{f.i}</span>
              <span className="text-[15px] font-semibold">{f.l}</span>
              <span className="text-[12px] text-muted">{f.d}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">2 · Što pita? <span className="normal-case tracking-normal text-muted/80">(za statistiku i raspored)</span></legend>
        <div className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <label key={k} className="flex min-h-9 cursor-pointer items-center rounded-full border border-line-strong px-3 text-[13px] font-semibold text-text-soft has-[:checked]:border-red-text has-[:checked]:bg-red/10 has-[:checked]:text-text has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-text">
              <input type="radio" name="kind" value={k} required className="sr-only" />{k}
            </label>
          ))}
        </div>
      </fieldset>
      <span className="-mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">3 · Pitanje i odgovor</span>

      {format === 'Slika' && (
        <div className="flex flex-col gap-2 rounded-[14px] bg-surface-2 p-3">
          <label className="flex flex-col gap-2 text-[14px] text-muted">
            Slika (screenshot karijere s Wikipedije, grb, stadion…)
            <input name="image" type="file" accept="image/*" required className="text-[14px] text-text file:mr-3 file:rounded-full file:border-0 file:bg-red file:px-4 file:py-2 file:font-semibold file:text-white" />
          </label>
          <label className="flex flex-col gap-2 text-[14px] text-muted">
            Što zacrniti na slici (prazno = točan odgovor)
            <input name="hide" placeholder="npr. ime igrača ili kluba" className="field min-h-11 bg-bg" />
          </label>
          <label className="flex items-center gap-2 text-[13px] text-muted"><input type="checkbox" name="mask" value="off" className="accent-red" /> Ne zacrnjuj (na slici nema imena)</label>
        </div>
      )}

      <label className="flex flex-col gap-2 text-[14px] text-muted">
        Pitanje
        <textarea name="prompt" required rows={2} maxLength={600} placeholder={format === 'Slika' ? 'npr. Čija je ovo karijera?' : format === 'Nabrajanje' ? 'npr. Nabroji strijelce Hrvatske na SP-u 1998.' : 'npr. Koji je klub osvojio Ligu prvaka 2004.?'} className="field bg-bg" />
      </label>

      {format === 'ABC' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[14px] text-muted">Opcije – označi točnu</legend>
          {['a', 'b', 'c', 'd'].map((k, i) => (
            <label key={k} className="flex items-center gap-2">
              <input type="radio" name="correct" value={i} required className="h-5 w-5 accent-red" aria-label={`Točna je ${k.toUpperCase()}`} />
              <span className="w-5 text-[14px] font-bold text-muted">{k.toUpperCase()}</span>
              <input name={`opt_${k}`} required={i < 2} className="field min-h-11 flex-1 bg-bg" aria-label={`Opcija ${k.toUpperCase()}`} />
            </label>
          ))}
        </fieldset>
      ) : format === 'Nabrajanje' ? (
        <label className="flex flex-col gap-2 text-[14px] text-muted">
          Stavke (svaka u svoj red; varijante iza |)
          <textarea name="items" required rows={5} placeholder={'Šuker\nProsinečki\nStanić | Mario Stanić'} className="field bg-bg" />
        </label>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-2 text-[14px] text-muted">Točan odgovor<input name="answer" required maxLength={120} className="field min-h-11 bg-bg" /></label>
          <label className="flex flex-col gap-2 text-[14px] text-muted">Prihvati i (zarezom, nije obavezno)<input name="accepted" placeholder="nadimak, samo prezime…" className="field min-h-11 bg-bg" /></label>
        </div>
      )}

      <label className="flex flex-col gap-2 text-[14px] text-muted">
        Objašnjenje nakon odgovora (nije obavezno)
        <input name="explanation" maxLength={400} className="field min-h-11 bg-bg" />
      </label>

      {state?.error && <p role="alert" className="text-[14px] text-red-text">{state.error}</p>}
      {state?.ok && <p role="status" className="text-[14px] text-ok">✓ {state.ok}</p>}
      <button disabled={pending} className="btn-primary">{pending ? (format === 'Slika' ? 'Spremam i zacrnjujem…' : 'Spremam…') : '+ Dodaj pitanje'}</button>
    </form>
  );
}
