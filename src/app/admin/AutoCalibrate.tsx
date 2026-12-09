'use client';

import { useEffect, useRef, useState } from 'react';
import { calibrateStep } from './igre/actions';

/**
 * Novi sadržaj (pitanja i zapisi igara) dobije AI procjenu težine sam, čim je admin u panelu –
 * bez gumba. Radi u serijama u pozadini; poslije težinu ispravljaju odgovori igrača.
 */
export function AutoCalibrate({ pending }: { pending: number }) {
  const [left, setLeft] = useState(0);
  const [error, setError] = useState('');
  const running = useRef(false);

  useEffect(() => {
    if (!pending || running.current) return;
    running.current = true;
    setError('');
    setLeft(pending);
    (async () => {
      for (let i = 0; i < 80; i++) {
        const r = await calibrateStep();
        const rest = r.left.questions + r.left.items;
        setLeft(rest);
        if (r.error) { setError(r.error); break; }
        if (!r.done || !rest) break;
      }
      running.current = false;
    })();
  }, [pending]);

  if (!left && !error) return null;
  return (
    <div role="status" className="fixed bottom-4 right-4 z-50 flex max-w-xs items-center gap-2.5 rounded-[12px] border border-line bg-surface px-3.5 py-2.5 text-[13px] text-text-soft shadow-lg">
      {!error && <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-text-soft" aria-hidden />}
      <span>{error ? `Procjena težine nije uspjela (${error}). Pokušat će opet.` : `AI procjenjuje težinu novog sadržaja… još ${left}`}</span>
    </div>
  );
}
