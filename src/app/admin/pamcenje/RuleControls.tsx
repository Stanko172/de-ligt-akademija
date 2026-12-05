'use client';

import { useState, useTransition } from 'react';
import { addRule, learnNow, rejectRule } from './actions';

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
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          await addRule(text);
          setText('');
        });
      }}
      className="flex gap-2 border-t border-line p-3"
    >
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder='Dodaj svoje pravilo, npr. "Više pitanja o BiH ligi"' className="min-h-11 flex-1 rounded-[10px] border border-line-strong bg-bg px-3 text-[15px] placeholder:text-muted focus:border-red-text focus:outline-none" aria-label="Novo pravilo" />
      <button type="submit" disabled={busy || !text.trim()} className="btn-ghost btn-sm">Dodaj</button>
    </form>
  );
}
