'use client';

import { useFormStatus } from 'react-dom';
import type { ReactNode } from 'react';

/** Gumb forme koji odmah pokaže da se nešto događa (i spriječi dvostruki klik). */
export function SubmitButton({ children, pendingText, className }: { children: ReactNode; pendingText: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} aria-busy={pending} className={className}>
      {pending ? <span className="inline-flex items-center gap-2"><span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />{pendingText}</span> : children}
    </button>
  );
}
