'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { aiRewriteQuestion, deleteQuestion, restoreQuestionVersion, setStatusFromList } from '../actions';

/** Sve radnje nad jednim pitanjem: AI preformulacija s uputom, ručno uređivanje, u trening / makni, vrati staru verziju, izbriši. */
export function QuestionActions({ id, status, hasPrevious, back }: { id: number; status: string; hasPrevious: boolean; back: string }) {
  const [pending, start] = useTransition();
  const [aiOpen, setAiOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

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
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => setAiOpen((o) => !o)} className="btn-ghost btn-sm">✦ Reci AI-ju</button>
        <Link href={`/admin/pitanja/${id}?back=${encodeURIComponent(back)}`} className="btn-ghost btn-sm">Uredi</Link>
        {status !== 'active' ? (
          <button type="button" disabled={pending} onClick={() => run(() => setStatusFromList(id, 'active'))} className="btn-primary btn-sm">U trening</button>
        ) : (
          <button type="button" disabled={pending} onClick={() => run(() => setStatusFromList(id, 'archived'))} className="btn-ghost btn-sm">Makni iz treninga</button>
        )}
        {hasPrevious && <button type="button" disabled={pending} onClick={() => run(() => restoreQuestionVersion(id))} className="btn-ghost btn-sm">Vrati staru verziju</button>}
        {confirmDelete ? (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => deleteQuestion(id))} className="btn-sm rounded-full bg-red px-3 font-semibold text-white">Da, izbriši</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="btn-ghost btn-sm">Odustani</button>
          </>
        ) : (
          <button type="button" disabled={pending} onClick={() => setConfirmDelete(true)} className="btn-ghost btn-sm text-red-text">Izbriši</button>
        )}
      </div>
      {aiOpen && (
        <div className="flex flex-col gap-2">
          <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={2} maxLength={1000} placeholder='Npr. "prelagano, pitaj za vratara umjesto strijelca" ili "dodaj trag o nadimku"' className="field bg-surface text-[15px]" aria-label="Uputa za AI" />
          <button type="button" disabled={pending || !instruction.trim()} onClick={sendAi} className="btn-primary btn-sm w-fit">
            {pending ? 'AI radi…' : 'Pošalji AI-ju'}
          </button>
        </div>
      )}
      {pending && !aiOpen && <span className="text-[13px] text-muted">Radim…</span>}
      {msg && <p role="status" className="text-[13px] text-text-soft">{msg}</p>}
    </div>
  );
}
