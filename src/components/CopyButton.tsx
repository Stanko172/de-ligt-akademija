'use client';

import { useState } from 'react';

export function CopyButton({ value, label = 'Kopiraj' }: { value: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setOk(true);
          setTimeout(() => setOk(false), 2000);
        } catch {}
      }}
      className="btn-ghost"
    >
      {ok ? '✓ Kopirano' : label}
    </button>
  );
}
