'use client';

import { useState, useTransition } from 'react';
import { addRule, learnNow, rejectRule } from './actions';

export function LearnNow({ pending }: { pending: number }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={busy || pending === 0} onClick={() => start(async () => setMsg((await learnNow()).message))} className="btn-primary w-fit">
        {busy ? 'AI uči…' : pending ? `Nauči sad (${pending} novih)` : 'Sve je naučeno'}
      </button>
      {msg && <p role="status" className="text-[14px] text-text-soft">{msg}</p>}
    </div>
  );
}

export function RejectRule({ id }: { id: number }) {
  const [busy, start] = useTransition();
  return (
    <button type="button" disabled={busy} onClick={() => start(() => rejectRule(id))} className="btn-ghost btn-sm shrink-0" aria-label="Makni pravilo">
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
      className="flex flex-col gap-2 sm:flex-row"
    >
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder='Dodaj pravilo, npr. "Više pitanja o BiH ligi"' className="field flex-1 bg-surface" aria-label="Novo pravilo" />
      <button type="submit" disabled={busy || !text.trim()} className="btn-ghost">Dodaj</button>
    </form>
  );
}
