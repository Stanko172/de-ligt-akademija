'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { MoreMenu } from '../_components/QuestionActions';
import { ProposalBox, type ProposalView } from '../_components/ProposalBox';
import { aiRewriteQuestion, deleteQuestion, markFlagsReviewed, resolveFlags, restoreQuestionVersion, sendFlagsToAi } from '../actions';

export type ReviewFlag = { reason: string; note: string | null; who: string };
export type ReviewItem = {
  id: number;
  prompt: string;
  answer: string;
  status: string;
  prev: { prompt: string; answer: string } | null;
  ai: { action: string; note: string; at: string } | null;
  /** AI prijedlog koji čeka odobrenje (pitanje je aktivno/prijavljeno) */
  proposal?: ProposalView | null;
  flags: ReviewFlag[];
};

const ACTION: Record<string, { label: string; cls: string }> = {
  rewrite: { label: 'Preformulirano', cls: 'bg-ok/15 text-ok' },
  archive: { label: 'Maknuto iz treninga', cls: 'bg-red/15 text-red-text' },
  keep: { label: 'Ostavljeno kako je', cls: 'bg-surface-2 text-text-soft' },
  pending: { label: 'Čeka AI', cls: 'bg-warn/15 text-warn' },
};

function when(iso: string) {
  return new Date(iso).toLocaleString('hr-HR', { timeZone: 'Europe/Sarajevo', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Jedna prijava: što su rekli, što je AI napravio (prije → sada) i jasne radnje. */
export function ReviewCard({ item }: { item: ReviewItem }) {
  const [pending, start] = useTransition();
  const [askOpen, setAskOpen] = useState(false);
  const chip = 'inline-flex h-8 items-center gap-1 rounded-[9px] px-2.5 text-[13px] font-semibold text-text-soft transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-50';
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const waiting = !item.ai;
  const a = item.proposal ? { label: 'Čeka tvoje odobrenje', cls: 'bg-warn/15 text-warn' } : (ACTION[waiting ? 'pending' : item.ai!.action] ?? ACTION.keep);
  const changed = item.ai?.action === 'rewrite' && item.prev && (item.prev.prompt !== item.prompt || item.prev.answer !== item.answer);

  if (gone) return null;

  return (
    <article className="card flex flex-col gap-4 p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${a.cls}`}>{a.label}</span>
        <span className="text-[12px] text-muted">{item.ai ? when(item.ai.at) : 'u obradi'} · #{item.id}</span>
      </header>

      {item.proposal ? <ProposalBox id={item.id} p={item.proposal} /> : item.ai?.note && <p className="text-[15px] leading-relaxed text-text-soft">{item.ai.note}</p>}

      {changed ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-1.5 rounded-[14px] border border-line p-3.5">
            <span className="eyebrow text-muted">Prije</span>
            <p className="whitespace-pre-line text-[14px] leading-snug text-muted">{item.prev!.prompt}</p>
            <p className="text-[14px] font-semibold text-muted">{item.prev!.answer}</p>
          </div>
          <div className="flex flex-col gap-1.5 rounded-[14px] border border-ok/30 bg-ok/5 p-3.5">
            <span className="eyebrow text-ok">Sada</span>
            <p className="whitespace-pre-line text-[15px] leading-snug">{item.prompt}</p>
            <p className="text-[15px] font-semibold text-red-text">{item.answer}</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 rounded-[14px] border border-line p-3.5">
          <p className="whitespace-pre-line text-[15px] leading-snug">{item.prompt}</p>
          <p className="text-[15px] font-semibold text-red-text">{item.answer}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {item.flags.map((f, i) => (
          <span key={i} className="inline-flex max-w-full items-baseline gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">
            <strong className="font-semibold text-text">{f.reason}</strong>
            {f.note && <span className="truncate text-text-soft">„{f.note}”</span>}
            <span className="shrink-0 text-muted">· {f.who}</span>
          </span>
        ))}
      </div>

      {askOpen && (
        <div className="flex flex-col gap-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={1000} placeholder='Što AI treba promijeniti? Npr. "vrati odgovor, ali makni trag o klubu"' className="field bg-surface text-[15px]" aria-label="Uputa za AI" />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending || !text.trim()}
              onClick={() =>
                start(async () => {
                  const r = await aiRewriteQuestion(item.id, text);
                  setMsg('error' in r ? r.error : r.note);
                  if (!('error' in r)) {
                    setText('');
                    setAskOpen(false);
                  }
                })
              }
              className="btn-primary btn-xs"
            >
              {pending ? 'AI radi…' : 'Pošalji'}
            </button>
            <button type="button" onClick={() => setAskOpen(false)} className="btn-ghost btn-xs">Odustani</button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="text-[13px] text-text-soft">{msg}</p>}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="flex items-center gap-1">
          <div className="flex flex-wrap items-center gap-0.5 rounded-[11px] border border-line bg-surface/60 p-0.5">
            {waiting ? (
              <button type="button" disabled={pending} onClick={() => start(async () => { const r = await sendFlagsToAi(item.id); if (!r.ok) setMsg('AI nije uspio, probaj opet ili odluči sam.'); })} className={chip}>✦ Pošalji AI-ju</button>
            ) : (
              !askOpen && <button type="button" disabled={pending} onClick={() => setAskOpen(true)} className={chip}>✦ Reci AI-ju</button>
            )}
            <Link href={`/admin/pitanja/${item.id}?back=/admin/prijave`} className={chip}>Uredi</Link>
            {!waiting && item.prev && <button type="button" disabled={pending} onClick={() => start(() => restoreQuestionVersion(item.id))} className={chip}>↺ Vrati staro</button>}
          </div>
          <MoreMenu
            disabled={pending}
            items={[
              { label: 'Isprobaj ↗', href: `/vjezba?pitanje=${item.id}` },
              { label: 'Arhiviraj', onClick: () => start(async () => { await resolveFlags(item.id, 'archive'); if (!waiting) await markFlagsReviewed(item.id); setGone(true); }) },
            ]}
            onDelete={() => start(async () => { await deleteQuestion(item.id); setGone(true); })}
          />
          {pending && <span className="ml-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-line-strong border-t-text-soft" aria-label="Radim…" />}
        </div>
        {waiting ? (
          <button type="button" disabled={pending} onClick={() => start(async () => { await resolveFlags(item.id, 'restore'); setGone(true); })} className="btn-primary btn-xs">Vrati u trening</button>
        ) : (
          <button type="button" disabled={pending} onClick={() => start(async () => { await markFlagsReviewed(item.id); setGone(true); })} className="btn-primary btn-xs">✓ U redu</button>
        )}
      </footer>
    </article>
  );
}
