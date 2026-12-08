'use client';

import { useState } from 'react';

/** Podijeli (mobitel) ili kopiraj (računalo) tekst i/ili link. */
export function ShareButton({ text, url, title, label = 'Podijeli', className = 'btn-primary' }: { text?: string; url?: string; title?: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  async function go() {
    const payload = [text, url].filter(Boolean).join('\n');
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title, text, url });
        return;
      }
    } catch {
      return; // korisnik je odustao
    }
    try {
      await navigator.clipboard.writeText(payload);
      setDone(true);
      setTimeout(() => setDone(false), 2200);
    } catch {}
  }
  return (
    <button type="button" onClick={go} className={className}>
      {done ? '✓ Kopirano' : label}
    </button>
  );
}
