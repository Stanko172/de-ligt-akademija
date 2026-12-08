'use client';

import { useEffect, useRef, useState } from 'react';
import type { Question } from '@/lib/data';
import { isListFormat } from '@/lib/topics';
import { assocColumns, revealedItems } from './QuestionBody';

/** Polje za odgovor prema formatu pitanja (ABC gumbi, kućice za postavu/nabrajanje/asocijaciju ili jedno polje).
 *  Šalje tekst; za asocijaciju i kućice šalje i pojedinačne kućice. */
export function AnswerInput({ q, busy, onSubmit }: { q: Question; busy: boolean; onSubmit: (text: string, slots?: string[]) => void }) {
  const [typed, setTyped] = useState('');
  const [slots, setSlots] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  const list = isListFormat(q.format) && !!q.list_items?.length;
  const assoc = q.format === 'Asocijacija' && (q.list_items?.length ?? 0) >= 2 && assocColumns(q.prompt).length === q.list_items!.length;
  const slotLabels: string[] =
    q.format === 'Postava' && q.lineup?.players?.some((p) => p.hidden)
      ? q.lineup.players.filter((p) => p.hidden).map((p) => (p.number ? `#${p.number}` : '?'))
      : list
        ? Array.from({ length: Math.max(1, q.list_items!.length - revealedItems(q.revealed_item).length) }, (_, k) => `${k + 1}.`)
        : assoc
          ? [...q.list_items!.map((_, k) => `${'ABCD'[k]} =`), 'Konačno']
          : [];
  const useSlots = slotLabels.length > 0 && slotLabels.length <= 14;

  useEffect(() => {
    setTyped('');
    setSlots([]);
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, [q.id]);

  function send() {
    if (useSlots) {
      const filled = slots.map((s) => s ?? '');
      onSubmit(assoc ? '' : filled.filter((v) => v.trim()).join('\n'), assoc ? Array.from({ length: slotLabels.length }, (_, k) => filled[k] ?? '') : undefined);
    } else onSubmit(typed);
  }

  if (q.format === 'ABC' && q.options) {
    return (
      <div className="stagger grid gap-2.5">
        {q.options.map((o, idx) => (
          <button key={idx} type="button" disabled={busy} onClick={() => onSubmit('ABCDEFGH'[idx])} className="btn-ghost min-h-14 justify-start gap-3 text-left">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[14px] font-bold text-red-text">{'ABCDEFGH'[idx]}</span>
            <span className="text-[16px] font-semibold">{o.replace(/^[A-H]\)\s*/, '')}</span>
          </button>
        ))}
        <button type="button" disabled={busy} onClick={() => onSubmit('')} className="btn min-h-12 text-[15px] font-semibold text-muted">Ne znam</button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex flex-col gap-3">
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
                  disabled={busy}
                />
              </label>
            );
          })}
        </div>
      ) : list ? (
        <textarea ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} rows={4} placeholder="Upiši stavke, svaku u svoj red ili odvojene zarezom" className="field bg-surface" aria-label="Tvoj odgovor" disabled={busy} />
      ) : (
        <input ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Tvoj odgovor" className="field min-h-[54px] bg-surface" aria-label="Tvoj odgovor" autoComplete="off" autoCapitalize="words" enterKeyHint="send" disabled={busy} />
      )}
      <div className="grid grid-cols-[1fr_2fr] gap-2.5">
        <button type="button" disabled={busy} onClick={() => onSubmit('')} className="btn-ghost px-2">Ne znam</button>
        <button type="submit" disabled={busy || (useSlots ? !slots.some((v) => v?.trim()) : !typed.trim())} className="btn-primary">
          {busy ? (<><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />Provjeravam…</>) : 'Odgovori'}
        </button>
      </div>
    </form>
  );
}
