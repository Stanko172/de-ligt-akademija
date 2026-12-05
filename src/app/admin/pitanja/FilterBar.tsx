'use client';

import { useRef } from 'react';

type Opt = Record<string, string>;

/** Traka filtera: izbornici odmah filtriraju, pretraga na Enter. */
export function FilterBar({ q, tema, format, status, ai, topics, formats, statuses, aiOptions }: { q?: string; tema?: string; format?: string; status?: string; ai?: string; topics: readonly string[]; formats: Opt; statuses: Opt; aiOptions: Opt }) {
  const ref = useRef<HTMLFormElement>(null);
  const submit = () => ref.current?.requestSubmit();
  const sel = 'min-h-11 rounded-[10px] border border-line-strong bg-bg px-3 text-[14px] text-text focus:border-red-text focus:outline-none';
  return (
    <form ref={ref} className="card flex flex-wrap items-center gap-2 p-3">
      <label className="flex min-h-11 min-w-[220px] flex-1 items-center gap-2 rounded-[10px] border border-line-strong bg-bg px-3 focus-within:border-red-text">
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input name="q" defaultValue={q} placeholder="Traži pitanje ili odgovor" className="w-full bg-transparent text-[15px] outline-none placeholder:text-muted" aria-label="Pretraga" />
      </label>
      <select name="tema" defaultValue={tema ?? ''} onChange={submit} className={sel} aria-label="Tema">
        <option value="">Sve teme</option>
        {topics.map((t) => <option key={t}>{t}</option>)}
      </select>
      <select name="format" defaultValue={format ?? ''} onChange={submit} className={sel} aria-label="Vrsta pitanja">
        <option value="">Sve vrste</option>
        {Object.entries(formats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <select name="status" defaultValue={status ?? 'active'} onChange={submit} className={sel} aria-label="Status">
        {Object.entries(statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <select name="ai" defaultValue={ai ?? ''} onChange={submit} className={sel} aria-label="AI ocjena">
        {Object.entries(aiOptions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </form>
  );
}
