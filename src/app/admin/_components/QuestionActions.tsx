'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { aiRewriteQuestion, approveQuality, deleteQuestion, restoreQuestionVersion, setStatusFromList } from '../actions';

/** Sve radnje nad jednim pitanjem: AI preformulacija s uputom, ručno uređivanje, u trening / makni, vrati staru verziju, izbriši. */
export function QuestionActions({ id, status, hasPrevious, back, verdict }: { id: number; status: string; hasPrevious: boolean; back: string; verdict?: string | null }) {
  const [pending, start] = useTransition();
  const [aiOpen, setAiOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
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
        setMsg(r.action === 'rewrite' ? `AI je preformulirao: ${r.note}` : r.action === 'archive' ? `AI je arhivirao: ${r.note}` : `AI nije mijenjao: ${r.note}`);
        setInstruction('');
        setAiOpen(false);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => setAiOpen((o) => !o)} className="btn-ghost btn-xs">✦ Reci AI-ju</button>
        {verdict && verdict !== 'ok' && !okOpen && (
          <button type="button" disabled={pending} onClick={() => setOkOpen(true)} className="btn-ghost btn-xs" title="Ne slažeš se s AI ocjenom – oznaka nestaje, pitanje ide u trening, AI to zapamti">
            ✓ Dobro je
          </button>
        )}
        <Link href={`/admin/pitanja/${id}?back=${encodeURIComponent(back)}`} className="btn-ghost btn-xs">Uredi</Link>
        <Link href={`/vjezba?pitanje=${id}`} target="_blank" className="btn-ghost btn-xs">Isprobaj ↗</Link>
        {status !== 'active' ? (
          <button type="button" disabled={pending} onClick={() => run(() => setStatusFromList(id, 'active'))} className="btn-primary btn-xs">U trening</button>
        ) : (
          <button type="button" disabled={pending} onClick={() => run(() => setStatusFromList(id, 'archived'))} className="btn-ghost btn-xs">Makni iz treninga</button>
        )}
        {hasPrevious && <button type="button" disabled={pending} onClick={() => run(() => restoreQuestionVersion(id))} className="btn-ghost btn-xs">Vrati staru verziju</button>}
        <span className="flex-1" />
        {confirmDelete ? (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => deleteQuestion(id))} className="btn btn-xs bg-red text-white">Da, izbriši</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="btn-ghost btn-xs">Odustani</button>
          </>
        ) : (
          <button type="button" disabled={pending} onClick={() => setConfirmDelete(true)} className="btn-xs inline-flex items-center rounded-[9px] px-3 font-semibold text-red-text hover:bg-red/10">Izbriši</button>
        )}
      </div>
      {aiOpen && (
        <div className="flex flex-col gap-2">
          <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={2} maxLength={1000} placeholder='Npr. "prelagano, pitaj za vratara umjesto strijelca" ili "dodaj trag o nadimku"' className="field bg-surface text-[15px]" aria-label="Uputa za AI" />
          <button type="button" disabled={pending || !instruction.trim()} onClick={sendAi} className="btn-primary btn-xs w-fit">
            {pending ? 'AI radi…' : 'Pošalji AI-ju'}
          </button>
        </div>
      )}
      {pending && !aiOpen && <span className="text-[13px] text-muted">Radim…</span>}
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
