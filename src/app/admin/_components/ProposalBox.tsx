'use client';

import { useTransition } from 'react';
import { approveAiProposal, rejectAiProposal } from '../actions';

export type ProposalView = {
  kind: 'edit' | 'archive' | 'publish';
  note: string;
  source: string;
  at: string;
  before: { prompt: string; answer: string };
  patch: { prompt?: string; answer?: string; explanation?: string | null };
};

const SOURCE: Record<string, string> = { admin_ai: 'tvoja uputa AI-ju', flag: 'prijava ekipe', editor: 'AI urednik', upgrade: 'novi format' };
const KIND: Record<string, string> = { edit: 'AI predlaže izmjenu', archive: 'AI predlaže da se pitanje makne', publish: 'AI predlaže da se pitanje vrati u trening' };

/** AI prijedlog za aktivno/prijavljeno pitanje: staro → novo, pa Odobri ili Odbij. Do odluke ekipa vidi staro pitanje. */
export function ProposalBox({ id, p }: { id: number; p: ProposalView }) {
  const [pending, start] = useTransition();
  const changedPrompt = p.kind === 'edit' && p.patch.prompt && p.patch.prompt !== p.before.prompt;
  const changedAnswer = p.kind === 'edit' && p.patch.answer && p.patch.answer !== p.before.answer;
  return (
    <div className="flex flex-col gap-2 rounded-[12px] border border-warn/40 bg-warn/5 p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
        <span className="font-semibold text-warn">✦ {KIND[p.kind] ?? 'AI prijedlog'}</span>
        <span className="text-muted">· {SOURCE[p.source] ?? p.source}</span>
      </div>
      {p.note && <p className="text-[13.5px] leading-snug text-text-soft">{p.note}</p>}
      {changedPrompt && (
        <div className="grid gap-1.5 text-[13.5px] leading-snug sm:grid-cols-2">
          <div className="rounded-[9px] bg-surface-2/60 p-2 text-muted line-through decoration-muted/50">{p.before.prompt}</div>
          <div className="rounded-[9px] bg-ok/10 p-2 text-text">{p.patch.prompt}</div>
        </div>
      )}
      {changedAnswer && (
        <p className="text-[13.5px]">
          Odgovor: <span className="text-muted line-through">{p.before.answer}</span> → <span className="font-semibold text-ok">{p.patch.answer}</span>
        </p>
      )}
      {p.kind === 'edit' && !changedPrompt && !changedAnswer && <p className="text-[13px] text-muted">Mijenja sitnice (varijante, objašnjenje, ocjenu).</p>}
      <div className="flex items-center gap-1.5">
        <button type="button" disabled={pending} onClick={() => start(() => approveAiProposal(id))} className="btn-primary btn-xs">✓ Odobri</button>
        <button type="button" disabled={pending} onClick={() => start(() => rejectAiProposal(id))} className="btn-ghost btn-xs">Odbij</button>
        {pending && <span className="ml-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-line-strong border-t-text-soft" aria-label="Radim…" />}
      </div>
    </div>
  );
}
