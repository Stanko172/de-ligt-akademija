'use client';

import { useState, useTransition } from 'react';
import { addRule, learnNow, polishRule, rejectRule } from './actions';

export function LearnNow({ pending }: { pending: number }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex shrink-0 flex-col items-start gap-1 md:items-end">
      <button type="button" disabled={busy || (!pending && !busy)} onClick={() => start(async () => setMsg((await learnNow()).message))} className={pending ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>
        {busy ? 'AI uči…' : pending ? `✦ Nauči sad (${pending})` : '✓ Naučeno'}
      </button>
      {msg && <p role="status" className="max-w-[320px] text-[12px] text-muted md:text-right">{msg.startsWith('Nije') ? msg : 'Gotovo – sažetak je gore.'}</p>}
    </div>
  );
}

type Rule = { id: number; rule: string; created_at: string };

/** Popis pravila s pretragom; micanje uz potvrdu (AI ga više ne smije vratiti). */
export function RulesList({ rules }: { rules: Rule[] }) {
  const [q, setQ] = useState('');
  const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const shown = q.trim() ? rules.filter((r) => norm(r.rule).includes(norm(q.trim()))) : rules;
  return (
    <div className="card flex flex-col gap-0 p-0">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Traži u pravilima (npr. asocijacija, grb, Tragovi)" className="min-h-9 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" aria-label="Traži pravila" />
        {q && <span className="text-[12px] tabular-nums text-muted">{shown.length} / {rules.length}</span>}
      </div>
      {!shown.length ? (
        <p className="px-5 py-5 text-[14px] text-muted">Nijedno pravilo ne sadrži „{q}”.</p>
      ) : (
        <ol className="flex flex-col">
          {shown.map((r) => (
            <RuleRow key={r.id} rule={r} n={rules.indexOf(r) + 1} />
          ))}
        </ol>
      )}
    </div>
  );
}

function RuleRow({ rule, n }: { rule: Rule; n: number }) {
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <li className="group flex items-start gap-3 border-b border-line px-4 py-3.5 transition-colors last:border-b-0 hover:bg-surface-2/40">
      <span className="mt-0.5 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-bold tabular-nums text-text-soft">{n}</span>
      <span className="flex-1 text-[14.5px] leading-relaxed">{rule.rule}</span>
      {confirm ? (
        <span className="flex shrink-0 items-center gap-1">
          <button type="button" disabled={busy} onClick={() => start(async () => { await rejectRule(rule.id); setGone(true); })} className="btn btn-xs bg-red text-white">{busy ? '…' : 'Makni'}</button>
          <button type="button" onClick={() => setConfirm(false)} className="btn-ghost btn-xs">Ne</button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="btn-xs inline-flex shrink-0 items-center rounded-[9px] px-2.5 font-semibold text-muted opacity-60 transition hover:bg-red/10 hover:text-red-text group-hover:opacity-100" aria-label="Makni pravilo">
          ✕
        </button>
      )}
    </li>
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
      className="card flex flex-col gap-2 p-3"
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
