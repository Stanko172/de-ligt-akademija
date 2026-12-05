'use client';

import { useState } from 'react';
import { generateNow } from './actions';

export function GenerateButton() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await generateNow();
      setMsg(r.status === 'done' ? `Gotovo: ${r.active} u trening, ${r.draft} u nacrte.` : `Nije uspjelo. ${r.log}`);
    } catch {
      setMsg('Prekinuto (možda je trajalo predugo). Pogledaj dnevnik ispod za koju minutu.');
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={run} disabled={busy} className="btn-primary w-fit">
        {busy ? (<><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />AI traži i piše… (1–4 min)</>) : 'Generiraj sad'}
      </button>
      {msg && <p role="status" className="whitespace-pre-line text-[14px] text-text-soft">{msg}</p>}
    </div>
  );
}
