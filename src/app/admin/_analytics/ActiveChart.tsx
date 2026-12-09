'use client';

import { useState } from 'react';

type Day = { day: string; active: number; new: number };

const BLUE = '#338ced';
const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('hr-HR', { day: 'numeric', month: 'numeric' });

/** Aktivni korisnici po danu: stupci, uz oznaku dana i novih registracija na prijelazu mišem ili dodiru. */
export function ActiveChart({ series }: { series: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 200, padL = 28, padB = 22, padT = 10;
  const max = Math.max(1, ...series.map((d) => d.active));
  const top = max <= 4 ? max : Math.ceil(max / 4) * 4;
  const ticks = top <= 4 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, top / 4, top / 2, (3 * top) / 4, top];
  const n = series.length || 1;
  const slot = (W - padL) / n;
  const bw = Math.max(2, Math.min(22, slot - 2));
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / top);
  const h = hover !== null ? series[hover] : null;
  const labelEvery = Math.ceil(n / 8);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Aktivni korisnici po danu" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--color-muted)">{t}</text>
          </g>
        ))}
        {series.map((d, i) => {
          const x = padL + i * slot + (slot - bw) / 2;
          const top0 = y(d.active);
          const bh = Math.max(0, H - padB - top0);
          const r = Math.min(4, bw / 2, bh);
          return (
            <g key={d.day}>
              {bh > 0 && (
                <path
                  d={`M${x},${H - padB} V${top0 + r} Q${x},${top0} ${x + r},${top0} H${x + bw - r} Q${x + bw},${top0} ${x + bw},${top0 + r} V${H - padB} Z`}
                  fill={BLUE} opacity={hover === null || hover === i ? 1 : 0.45}
                />
              )}
              {i % labelEvery === 0 && <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--color-muted)">{fmt(d.day)}</text>}
              <rect x={padL + i * slot} y={padT} width={slot} height={H - padT - padB} fill="transparent"
                onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-[10px] border border-line-strong bg-surface-2 px-3 py-2 text-[13px] shadow-lg"
          style={{ left: `clamp(0px, calc(${((padL + (hover! + 0.5) * slot) / W) * 100}% - 70px), calc(100% - 150px))` }}>
          <div className="font-semibold text-text">{new Date(`${h.day}T12:00:00`).toLocaleDateString('hr-HR', { weekday: 'short', day: 'numeric', month: 'numeric' })}</div>
          <div className="text-text-soft">{h.active} aktivnih{h.new ? ` · ${h.new} novih` : ''}</div>
        </div>
      )}
    </div>
  );
}
