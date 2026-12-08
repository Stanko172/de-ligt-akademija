'use client';

import { useState, type ReactNode } from 'react';

/** Segmentirani prekidač sa sadržajem (paneli se slažu na serveru). */
export function Tabs({ tabs, initial = 0, label }: { tabs: { id: string; label: ReactNode; panel: ReactNode }[]; initial?: number; label: string }) {
  const [active, setActive] = useState(initial);
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={label} className="segmented">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={i === active}
            aria-controls={`panel-${t.id}`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const n = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
                setActive(n);
                document.getElementById(`tab-${tabs[n].id}`)?.focus();
              }
            }}
            className="segment"
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={i !== active} className={i === active ? 'animate-fade' : ''}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
