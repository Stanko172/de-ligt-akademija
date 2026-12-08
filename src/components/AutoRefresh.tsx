'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Osvježava stranicu dok se čeka nešto (npr. da protivnik odigra). Samo dok je stranica vidljiva, i odmah kad se vratiš u aplikaciju. */
export function AutoRefresh({ every = 3000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') router.refresh(); };
    const t = setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [router, every]);
  return null;
}
