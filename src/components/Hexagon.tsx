import type { HexValue } from '@/lib/hexagon';

const R = 96;
const C = 130;
/** 40 nije središte (kao u PES-u): 30 je središte, 99 rub. */
const r = (v: number | null) => (((v ?? 40) - 30) / 69) * R;
const pt = (i: number, rad: number) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 3;
  return [C + rad * Math.cos(a), C + rad * Math.sin(a)] as const;
};
const poly = (vals: (number | null)[]) => vals.map((v, i) => pt(i, r(v)).join(',')).join(' ');

/** Šesterokut s ocjenama; `compare` = suigrač preko tebe (zlatno). */
export function Hexagon({ axes, compare, label = 'Ti', compareLabel }: { axes: HexValue[]; compare?: HexValue[]; label?: string; compareLabel?: string }) {
  const desc = axes.map((a, i) => `${a.label} ${a.value ?? 'nepoznato'}${compare ? ` prema ${compare[i]?.value ?? 'nepoznato'}` : ''}`).join(', ');
  return (
    <figure className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 260 260" className="w-full max-w-[300px]" role="img" aria-label={`Šesterokut: ${desc}`}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon key={f} points={[0, 1, 2, 3, 4, 5].map((i) => pt(i, R * f).join(',')).join(' ')} fill="none" stroke="var(--color-line, #2e2e34)" strokeWidth={f === 1 ? 1.5 : 1} />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={C} y1={C} x2={pt(i, R)[0]} y2={pt(i, R)[1]} stroke="var(--color-line, #2e2e34)" strokeWidth={1} />)}
        {compare && <polygon points={poly(compare.map((a) => a.value))} fill="rgba(242,193,78,0.18)" stroke="#f2c14e" strokeWidth={2} strokeLinejoin="round" />}
        <polygon points={poly(axes.map((a) => a.value))} fill="rgba(208,47,60,0.28)" stroke="#e2434f" strokeWidth={2.5} strokeLinejoin="round" />
        {axes.map((a, i) => {
          const [x, y] = pt(i, R + 22);
          return (
            <g key={a.key}>
              <text x={x} y={y - 5} textAnchor="middle" fontSize="11" fontWeight={700} fill="#a6a6ae" letterSpacing="0.06em">{a.key}</text>
              <text x={x} y={y + 10} textAnchor="middle" fontSize="15" fontWeight={700} fill={a.value == null ? '#6b6b75' : '#f2f2f4'} className="tabular-nums">
                {a.value ?? '?'}{compare ? <tspan fill="#f2c14e" fontSize="12">{` ${compare[i]?.value ?? '?'}`}</tspan> : null}
              </text>
            </g>
          );
        })}
      </svg>
      {compare && (
        <figcaption className="flex items-center gap-4 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#e2434f]" />{label}</span>
          <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[#f2c14e]" />{compareLabel}</span>
        </figcaption>
      )}
    </figure>
  );
}

/** Kratka legenda osi (što znači koja kratica). */
export function HexLegend({ axes }: { axes: HexValue[] }) {
  return (
    <details className="text-center text-[12px] text-muted">
      <summary className="mx-auto w-fit cursor-pointer list-none py-1 underline decoration-line-strong underline-offset-4 [&::-webkit-details-marker]:hidden">Što znače kratice?</summary>
      <p className="mt-1 leading-relaxed">
        {axes.map((a) => `${a.key} ${a.label}`).join(' · ')}
        <br />Ocjene 40–99 iz odgovora u treningu i dnevnom kvizu (zadnjih 60 dana). „?” = još premalo odgovora.
      </p>
    </details>
  );
}
