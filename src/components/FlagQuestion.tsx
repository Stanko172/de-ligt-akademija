'use client';

import { useState } from 'react';
import { flagQuestion } from '@/app/(app)/trening/actions';
import { FLAG_LABELS, FLAG_REASONS, type FlagReason } from '@/lib/flags';

/** Mali "Loše pitanje?" ispod odgovora: razlog jednim dodirom, bilješka po želji. */
export function FlagQuestion({ questionId }: { questionId: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FlagReason | null>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [hidden, setHidden] = useState(false);

  async function send() {
    if (!reason) return;
    setState('sending');
    try {
      const r = await flagQuestion(questionId, reason, note);
      setHidden(r.hidden);
      setState('sent');
    } catch {
      setState('error');
    }
  }

  if (state === 'sent') {
    return (
      <p role="status" className="animate-enter text-[13px] text-muted">
        Hvala, javljeno.{hidden ? ' Pitanje je maknuto iz treninga dok ga admin ne pregleda.' : ''}
      </p>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start text-[13px] font-semibold text-muted underline-offset-4 hover:text-text-soft hover:underline">
        Loše pitanje?
      </button>
    );
  }

  return (
    <div className="flex animate-enter flex-col gap-3 rounded-[14px] border border-line p-3">
      <span className="text-[14px] font-semibold">Što ne valja?</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Razlog prijave">
        {FLAG_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={reason === r}
            onClick={() => setReason(r)}
            className={`min-h-10 rounded-full border px-3.5 text-[14px] transition-colors ${reason === r ? 'border-red bg-red/15 font-semibold text-text' : 'border-line text-text-soft hover:bg-surface'}`}
          >
            {FLAG_LABELS[r]}
          </button>
        ))}
      </div>
      {(reason === 'netocno' || reason === 'nejasno' || reason === 'drugo') && (
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={reason === 'netocno' ? 'Što je točno? (nije obavezno)' : 'Kratko objasni (nije obavezno)'} className="field min-h-11 bg-surface text-[15px]" aria-label="Bilješka" />
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost btn-sm">Odustani</button>
        <button type="button" onClick={send} disabled={!reason || state === 'sending'} className="btn-primary btn-sm">{state === 'sending' ? 'Šaljem…' : 'Prijavi'}</button>
      </div>
      {state === 'error' && <p className="text-[13px] text-warn">Nije uspjelo. Probaj ponovno.</p>}
    </div>
  );
}
