'use client';

import { useEffect, useState, useTransition } from 'react';
import { currentSubscription, enablePush, pushSupport } from './push-client';

/**
 * Pitanje u pravom trenutku (npr. nakon poslanog izazova). Prikaže se jednom po temi;
 * pravi upit preglednika dolazi tek kad korisnik klikne "Uključi".
 */
export function NotifyPrompt({ id, title, text, kinds }: { id: string; title: string; text: string; kinds: string[] }) {
  const [show, setShow] = useState(false);
  const [done, setDone] = useState('');
  const [pending, start] = useTransition();
  const key = `dla-ask-${id}`;

  useEffect(() => {
    let seen = false;
    try { seen = !!localStorage.getItem(key); } catch {}
    if (seen || pushSupport() !== 'ok' || Notification.permission === 'granted') {
      // već dopušteno: ne pitaj, ali ni ne smetaj
      return;
    }
    currentSubscription().then((s) => setShow(!s)).catch(() => {});
  }, [key]);

  const close = () => { try { localStorage.setItem(key, '1'); } catch {} setShow(false); };
  if (!show) return null;

  return (
    <div role="region" aria-label="Obavijesti" className="card flex animate-enter flex-col gap-3 border border-line-strong p-4">
      {done ? <p className="text-[15px]">{done}</p> : (
        <>
          <div className="flex items-start gap-3">
            <span aria-hidden className="text-[24px]">🔔</span>
            <div className="flex flex-col gap-1">
              <p className="text-[15px] font-semibold">{title}</p>
              <p className="text-[13px] text-muted">{text} Najviše 2 dnevno, nikad noću.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={close} className="btn-ghost btn-sm">Ne sad</button>
            <button type="button" disabled={pending} onClick={() => start(async () => {
              const r = await enablePush(kinds);
              try { localStorage.setItem(key, '1'); } catch {}
              if (r.error) setDone(r.error);
              else { setDone('✓ Uključeno. Sve postavke su u Profilu.'); setTimeout(() => setShow(false), 2500); }
            })} className="btn-primary btn-sm">Uključi</button>
          </div>
        </>
      )}
    </div>
  );
}
