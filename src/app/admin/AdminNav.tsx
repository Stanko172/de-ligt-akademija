'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Icon = 'home' | 'calendar' | 'list' | 'flag' | 'spark' | 'brain' | 'file' | 'users' | 'chart';
type Item = { href: string; label: string; icon: Icon; badge?: 'flags' | 'drafts' | 'games' | 'feedback' };

const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ href: '/admin', label: 'Pregled', icon: 'home' }, { href: '/admin/analitika', label: 'Analitika', icon: 'chart', badge: 'feedback' }] },
  {
    title: 'Pitanja',
    items: [
      { href: '/admin/pitanja', label: 'Baza pitanja', icon: 'list', badge: 'drafts' },
      { href: '/admin/prijave', label: 'Prijave', icon: 'flag', badge: 'flags' },
    ],
  },
  {
    title: 'AI',
    items: [
      { href: '/admin/generator', label: 'AI generator', icon: 'spark' },
      { href: '/admin/ai-igre', label: 'AI za igre', icon: 'spark', badge: 'games' },
      { href: '/admin/pamcenje', label: 'AI pamćenje', icon: 'brain' },
      { href: '/admin/prezentacija', label: 'Materijal za AI', icon: 'file' },
    ],
  },
  {
    title: 'Ekipa',
    items: [
      { href: '/admin/ekipe', label: 'Ekipe', icon: 'calendar' },
      { href: '/admin/igre', label: 'Sadržaj igara', icon: 'spark' },
      { href: '/admin/clanovi', label: 'Članovi', icon: 'users' },
    ],
  },
];

const PATHS: Record<Icon, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
  file: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  users: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
};

function Glyph({ name }: { name: Icon }) {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function AdminNav({ counts }: { counts: { flags: number; drafts: number; games: number; feedback: number } }) {
  const path = usePathname();
  const active = (h: string) => (h === '/admin' ? path === h : path.startsWith(h));
  const badge = (it: Item) => (it.badge ? counts[it.badge] : 0);
  const all = GROUPS.flatMap((g) => g.items);

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[244px] shrink-0 flex-col border-r border-line px-3 py-7 lg:flex">
        <div className="mb-7 px-3">
          <div className="h-display text-[19px]">Upravljanje</div>
          <div className="text-[13px] text-muted">De Ligt Akademija</div>
        </div>
        <nav aria-label="Upravljanje" className="flex flex-col gap-5">
          {GROUPS.map((g, gi) => (
            <div key={gi} className="flex flex-col gap-0.5">
              {g.title && <span className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted/80">{g.title}</span>}
              {g.items.map((it) => {
                const on = active(it.href);
                const n = badge(it);
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    aria-current={on ? 'page' : undefined}
                    className={`flex min-h-[40px] items-center gap-3 rounded-[10px] px-3 text-[14.5px] transition-colors ${on ? 'bg-surface font-semibold text-text' : 'text-text-soft hover:bg-surface/60 hover:text-text'}`}
                  >
                    <span className={on ? 'text-red-text' : 'text-muted'}><Glyph name={it.icon} /></span>
                    <span className="flex-1">{it.label}</span>
                    {n > 0 && <span className="min-w-6 rounded-full bg-red px-1.5 text-center text-[12px] font-bold leading-5 text-white">{n}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="flex-1" />
        <Link href="/" className="flex min-h-[40px] items-center gap-2 rounded-[10px] px-3 text-[14px] text-muted hover:bg-surface/60 hover:text-text">← Natrag u aplikaciju</Link>
      </aside>

      <nav aria-label="Upravljanje" className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-line bg-bg/95 px-3 py-2.5 backdrop-blur lg:hidden">
        <Link href="/" className="flex min-h-10 shrink-0 items-center px-2.5 text-[14px] text-muted">←</Link>
        {all.map((it) => {
          const on = active(it.href);
          const n = badge(it);
          return (
            <Link key={it.href} href={it.href} aria-current={on ? 'page' : undefined} className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] ${on ? 'bg-surface font-semibold text-text' : 'text-text-soft'}`}>
              {it.label}
              {n > 0 && <span className="rounded-full bg-red px-1.5 text-[11px] font-bold leading-[18px] text-white">{n}</span>}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
