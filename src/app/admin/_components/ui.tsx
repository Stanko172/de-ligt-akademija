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
