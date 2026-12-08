'use client';

import { useEffect, useState } from 'react';

/** Odbrojavanje do ponoći (novi dnevni kviz) po lokalnom vremenu Sarajevo/Zagreb. */
export function Countdown({ prefix = 'Novi kviz za' }: { prefix?: string }) {
  const [txt, setTxt] = useState('');
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const local = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Sarajevo' }));
      const mid = new Date(local);
      mid.setHours(24, 0, 0, 0);
      const s = Math.max(0, Math.floor((+mid - +local) / 1000));
      const p = (n: number) => String(n).padStart(2, '0');
      setTxt(`${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tabular-nums">{prefix} {txt}</span>;
}
