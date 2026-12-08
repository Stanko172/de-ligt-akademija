import Link from 'next/link';
import type { ReactNode } from 'react';

/** Zaglavlje svake admin stranice: naslov, kratak opis i glavne radnje desno. */
export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="flex flex-col gap-3">
      {back && (
        <Link href={back.href} className="w-fit text-[14px] text-muted hover:text-text">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 max-w-[640px] flex-col gap-1.5">
          <h1 className="h-display text-[28px] leading-tight">{title}</h1>
          {description && <p className="text-[15px] leading-relaxed text-muted">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

type Tone = 'ok' | 'warn' | 'bad' | 'neutral' | 'info';
const TONE: Record<Tone, string> = {
  ok: 'bg-ok/12 text-ok',
  warn: 'bg-warn/12 text-warn',
  bad: 'bg-red/15 text-red-text',
  neutral: 'bg-surface-2 text-text-soft',
  info: 'bg-text/8 text-text',
};

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${TONE[tone]}`}>{children}</span>;
}

export function SectionTitle({ children, count, actions }: { children: ReactNode; count?: number | null; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">
        {children}
        {count != null && <span className="ml-1.5 text-text-soft">{count}</span>}
      </h2>
      {actions}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[20px] border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="text-[16px] font-semibold">{title}</p>
      {text && <p className="max-w-[420px] text-[14px] leading-relaxed text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Razina svladanosti teme kao oznaka u boji. */
export function LevelPill({ level }: { level: string }) {
  const tone = level === 'Jak' ? 'ok' : level === 'Solidno' ? 'info' : level === 'Za učenje' ? 'warn' : 'neutral';
  return <Pill tone={tone}>{level}</Pill>;
}

/** Tanka traka napretka (0–1). */
export function Meter({ value, tone = 'neutral' }: { value: number; tone?: 'ok' | 'warn' | 'neutral' | 'red' }) {
  const color = tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : tone === 'red' ? 'bg-red' : 'bg-text-soft';
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
      <span className={`block h-full origin-left animate-fill rounded-full ${color}`} style={{ width: `${Math.max(3, Math.round(value * 100))}%` }} />
    </span>
  );
}

/** Boja avatara iz imena – svaki igrač ima svoju, uvijek istu. */
export function hueOf(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function Avatar({ name, size = 44, ring }: { name: string; size?: number; ring?: 'gold' | 'red' }) {
  const h = hueOf(name);
  return (
    <span
      aria-hidden
      className={`h-display flex shrink-0 items-center justify-center rounded-full ${ring === 'gold' ? 'ring-2 ring-[#f2c14e] ring-offset-2 ring-offset-bg' : ring === 'red' ? 'ring-2 ring-red-text ring-offset-2 ring-offset-bg' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${h} 38% 24%)`, color: `hsl(${h} 85% 78%)` }}
    >
      {name.replace(/\(.*?\)/g, '').trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
