'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Osvježava stranicu dok se čeka nešto što se događa uživo (npr. protivnik još igra). */
export function AutoRefresh({ every = 3000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
