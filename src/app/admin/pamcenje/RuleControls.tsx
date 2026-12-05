'use client';

import { useState, useTransition } from 'react';
import { addRule, learnNow, polishRule, rejectRule } from './actions';

export function LearnNow({ pending }: { pending: number }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      {pending > 0 || busy ? (
        <button type="button" disabled={busy} onClick={() => start(async () => setMsg((await learnNow()).message))} className="btn-primary btn-sm">
          {busy ? 'AI uči…' : `✦ Nauči sad (${pending} novih)`}
        </button>
      ) : (
        <span className="text-[14px] text-muted">✓ Sve je naučeno</span>
      )}
      {msg && <p role="status" className="max-w-[360px] text-right text-[13px] text-text-soft">{msg}</p>}
    </div>
  );
}

export function RejectRule({ id }: { id: number }) {
  const [busy, start] = useTransition();
  return (
    <button type="button" disabled={busy} onClick={() => start(() => rejectRule(id))} className="btn-xs shrink-0 inline-flex items-center rounded-[9px] px-3 font-semibold text-muted opacity-70 transition hover:bg-red/10 hover:text-red-text group-hover:opacity-100" aria-label="Makni pravilo">
      {busy ? '…' : 'Makni'}
    </button>
  );
}

export function AddRule() {
  const [text, setText] = useState('');
  const [busy, start] = useTransition();
  const [polishing, startPolish] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [polished, setPolished] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          await addRule(text);
          setText('');
          setPolished(false);
        });
      }}
      className="flex flex-col gap-2 border-t border-line p-3"
    >
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setPolished(false);
        }}
        rows={2}
        maxLength={500}
        placeholder='Dodaj svoje pravilo, npr. "manje pitanja o sucima, ekipa to ne voli"'
        className="w-full resize-none rounded-[10px] border border-line-strong bg-bg px-3 py-2.5 text-[15px] placeholder:text-muted focus:border-red-text focus:outline-none"
        aria-label="Novo pravilo"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={polishing || busy || !text.trim()}
          onClick={() =>
            startPolish(async () => {
              setErr(null);
              const r = await polishRule(text);
              if (r.rule) {
                setText(r.rule);
                setPolished(true);
              } else setErr(r.error ?? 'AI nije uspio.');
            })
          }
          className="btn-ghost btn-xs"
        >
          {polishing ? 'AI piše…' : '✦ Uredi s AI'}
        </button>
        <button type="submit" disabled={busy || polishing || !text.trim()} className="btn-primary btn-xs">{busy ? 'Dodajem…' : 'Dodaj pravilo'}</button>
        {polished && !polishing && <span className="text-[12px] text-muted">AI je preoblikovao – provjeri i dodaj.</span>}
        {err && <span role="alert" className="text-[12px] text-warn">{err}</span>}
      </div>
    </form>
  );
}
