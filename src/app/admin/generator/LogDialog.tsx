'use client';

import { useRef } from 'react';

/** Gumb koji otvara cijeli dnevnik jednog pokretanja u prozoru. */
export function LogDialog({ title, log }: { title: string; log: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className="btn-ghost btn-sm">Dnevnik</button>
      <dialog ref={ref} className="m-auto w-[min(760px,92vw)] rounded-[18px] border border-line bg-bg p-0 text-text backdrop:bg-black/60" onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="text-[15px] font-semibold">{title}</span>
          <button type="button" onClick={() => ref.current?.close()} className="btn-ghost btn-sm" aria-label="Zatvori">Zatvori</button>
        </div>
        <pre className="max-h-[70vh] overflow-y-auto whitespace-pre-wrap break-words px-5 py-4 font-mono text-[12.5px] leading-relaxed text-text-soft">{log || 'Dnevnik je prazan.'}</pre>
      </dialog>
    </>
  );
}
