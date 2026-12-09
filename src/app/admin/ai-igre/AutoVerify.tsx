'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { verifyBingoStep } from '../igre/actions';

/**
 * Novi Bingo igrači (AI ili Claude chat) provjere se sami čim su tu – bez gumba.
 * Čita s Wikipedije i Wikidate u serijama po 5 dok ima neprovjerenih; provjereni ostaju skice za pregled.
 */
export function AutoVerify({ left: initial }: { left: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(initial);
  const [msg, setMsg] = useState('');
  const running = useRef(false);

  useEffect(() => {
    setLeft(initial);
    if (!initial || running.current) return;
    running.current = true;
    (async () => {
      for (let i = 0; i < 120; i++) {
        const r = await verifyBingoStep();
        if (r.error) { setMsg(`Provjera je zapela: ${r.error}. Pokušat će opet kad otvoriš stranicu.`); break; }
        setLeft(r.left);
        if (!r.left || !r.done) break;
      }
      running.current = false;
      router.refresh();
    })();
  }, [initial, router]);

  if (!left && !msg) return null;
  return (
    <div role="status" className="card flex items-center gap-3 p-4 text-[14px]">
      {left > 0 && <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-text-soft" aria-hidden />}
      <span className={msg ? 'text-warn' : 'text-text-soft'}>{msg || `Provjeravam ${left} Bingo igrača s Wikipedije i Wikidate…`}</span>
    </div>
  );
}
