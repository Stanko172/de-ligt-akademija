'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { aiRewriteQuestion, approveQuality, deleteQuestion, restoreQuestionVersion, setStatusFromList } from '../actions';

/** Sve radnje nad jednim pitanjem: AI preformulacija s uputom, ručno uređivanje, u trening / makni, vrati staru verziju, izbriši. */
export function QuestionActions({ id, status, hasPrevious, back, verdict }: { id: number; status: string; hasPrevious: boolean; back: string; verdict?: string | null }) {
  const [pending, start] = useTransition();
  const [aiOpen, setAiOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [okOpen, setOkOpen] = useState(false);
  const [why, setWhy] = useState('');

  function run(fn: () => Promise<unknown>) {
    setMsg(null);
    start(async () => {
      await fn();
    });
  }

  function sendAi() {
    setMsg(null);
    start(async () => {
      const r = await aiRewriteQuestion(id, instruction);
      if ('error' in r) setMsg(r.error);
      else {
        setMsg(r.proposed ? `AI prijedlog čeka tvoje odobrenje (gore): ${r.note}` : r.action === 'rewrite' ? `AI je preradio nacrt: ${r.note}` : r.action === 'archive' ? `AI je arhivirao nacrt: ${r.note}` : `AI nije mijenjao: ${r.note}`);
        setInstruction('');
        setAiOpen(false);
      }
    });
  }

  const chip = 'inline-flex h-8 items-center gap-1 rounded-[9px] px-2.5 text-[13px] font-semibold text-text-soft transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-50';
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <div className="flex flex-wrap items-center gap-0.5 rounded-[11px] border border-line bg-surface/60 p-0.5">
          <button type="button" disabled={pending} onClick={() => { setAiOpen((o) => !o); setOkOpen(false); }} className={`${chip} ${aiOpen ? 'bg-surface-2 text-text' : ''}`}>✦ AI</button>
          <Link href={`/admin/pitanja/${id}?back=${encodeURIComponent(back)}`} className={chip}>Uredi</Link>
          {verdict && verdict !== 'ok' && (
            <button type="button" disabled={pending} onClick={() => { setOkOpen((o) => !o); setAiOpen(false); }} className={`${chip} ${okOpen ? 'bg-surface-2 text-text' : ''}`} title="Ne slažeš se s AI ocjenom">✓ Dobro je</button>
          )}
          {status !== 'active' ? (
            <button type="button" disabled={pending} onClick={() => run(() => setStatusFromList(id, 'active'))} className={`${chip} text-ok hover:text-ok`}>↑ U trening</button>
          ) : (
            <button type="button" disabled={pending} onClick={() => run(() => setStatusFromList(id, 'archived'))} className={chip}>Arhiviraj</button>
          )}
        </div>
        <MoreMenu
          disabled={pending}
          items={[
            { label: 'Isprobaj ↗', href: `/vjezba?pitanje=${id}` },
            ...(hasPrevious ? [{ label: '↺ Vrati staru verziju', onClick: () => run(() => restoreQuestionVersion(id)) }] : []),
          ]}
          onDelete={() => run(() => deleteQuestion(id))}
        />
        {pending && <span className="ml-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-line-strong border-t-text-soft" aria-label="Radim…" />}
      </div>
      {aiOpen && (
        <div className="flex flex-col gap-2">
          <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={2} maxLength={1000} placeholder='Npr. "prelagano, pitaj za vratara umjesto strijelca" ili "dodaj trag o nadimku"' className="field bg-surface text-[15px]" aria-label="Uputa za AI" />
          <button type="button" disabled={pending || !instruction.trim()} onClick={sendAi} className="btn-primary btn-xs w-fit">
            {pending ? 'AI radi…' : 'Pošalji AI-ju'}
          </button>
        </div>
      )}
      {okOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await approveQuality(id, why);
              setOkOpen(false);
              setWhy('');
            });
          }}
          className="flex w-full flex-col gap-2 rounded-[12px] border border-line bg-surface-2/50 p-2.5"
        >
          <input
            value={why}
            onChange={(e) => setWhy(e.target.value)}
            maxLength={500}
            autoFocus
            placeholder="Zašto je dobro? (nije obavezno) – npr. „Vukojević je ekipi poznat iz reprezentacije”"
            className="min-h-9 rounded-[9px] border border-line-strong bg-bg px-3 text-[14px] outline-none focus:border-red-text"
            aria-label="Razlog"
          />
          <div className="flex gap-1.5">
            <button type="submit" disabled={pending} className="btn-primary btn-xs">{pending ? 'Spremam…' : '✓ Dobro je'}</button>
            <button type="button" onClick={() => setOkOpen(false)} className="btn-ghost btn-xs">Odustani</button>
          </div>
        </form>
      )}
      {msg && <p role="status" className="text-[13px] text-text-soft">{msg}</p>}
    </div>
  );
}

/** "⋯" izbornik za rjeđe radnje; brisanje traži potvrdu unutar izbornika (ne razvlači red). */
export function MoreMenu({ items, onDelete, disabled }: { items: { label: string; href?: string; onClick?: () => void }[]; onDelete: () => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) {
        setOpen(false);
        setConfirm(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const item = 'flex w-full items-center rounded-[8px] px-3 py-2 text-left text-[13.5px] font-semibold text-text-soft hover:bg-surface-2 hover:text-text';
  return (
    <div ref={ref} className="relative">
      <button type="button" disabled={disabled} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Više radnji" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[18px] leading-none text-muted hover:bg-surface-2 hover:text-text">
        ⋯
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-10 z-20 flex w-56 animate-enter flex-col gap-0.5 rounded-[12px] border border-line-strong bg-bg p-1 shadow-xl">
          {items.map((it) =>
            it.href ? (
              <Link key={it.label} role="menuitem" href={it.href} target="_blank" className={item} onClick={() => setOpen(false)}>
                {it.label}
              </Link>
            ) : (
              <button key={it.label} role="menuitem" type="button" className={item} onClick={() => { it.onClick?.(); setOpen(false); }}>
                {it.label}
              </button>
            ),
          )}
          <span className="my-0.5 border-t border-line" />
          {confirm ? (
            <div className="flex items-center gap-1 px-1 py-1">
              <span className="flex-1 px-2 text-[12.5px] text-muted">Trajno izbrisati?</span>
              <button type="button" className="btn btn-xs bg-red text-white" onClick={() => { onDelete(); setOpen(false); setConfirm(false); }}>Da</button>
              <button type="button" className="btn-ghost btn-xs" onClick={() => setConfirm(false)}>Ne</button>
            </div>
          ) : (
            <button role="menuitem" type="button" className={`${item} text-red-text hover:text-red-text`} onClick={() => setConfirm(true)}>
              Izbriši…
            </button>
          )}
        </div>
      )}
    </div>
  );
}
