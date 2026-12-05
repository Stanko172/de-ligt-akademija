'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/admin', label: 'Pregled' },
  { href: '/admin/kviz', label: 'Zakaži kviz' },
  { href: '/admin/generator', label: 'AI generator' },
  { href: '/admin/prezentacija', label: 'Materijal za AI' },
  { href: '/admin/pamcenje', label: 'AI pamćenje' },
  { href: '/admin/pitanja', label: 'Baza pitanja' },
  { href: '/admin/prijave', label: 'Prijave' },
  { href: '/admin/clanovi', label: 'Članovi' },
];

export function AdminNav() {
  const path = usePathname();
  const active = (h: string) => (h === '/admin' ? path === h : path.startsWith(h));
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[250px] shrink-0 flex-col gap-1 border-r border-line px-4 py-8 lg:flex">
        <div className="mb-6 px-3">
          <div className="h-display text-[20px]">Upravljanje</div>
          <div className="text-[13px] text-muted">De Ligt Akademija</div>
        </div>
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href} aria-current={active(it.href) ? 'page' : undefined}
            className={`flex min-h-[44px] items-center rounded-[12px] px-3 text-[15px] ${active(it.href) ? 'bg-surface font-semibold text-red-text' : 'text-text-soft hover:bg-surface'}`}>
            {it.label}
          </Link>
        ))}
        <div className="flex-1" />
        <Link href="/" className="flex min-h-[44px] items-center px-3 text-[14px] text-muted hover:text-text">← Natrag u aplikaciju</Link>
      </aside>
      <nav aria-label="Upravljanje" className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-line bg-bg px-4 py-3 lg:hidden">
        <Link href="/" className="flex min-h-10 shrink-0 items-center px-3 text-[14px] text-muted">← App</Link>
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href} className={`flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-[14px] ${active(it.href) ? 'bg-surface font-semibold text-red-text' : 'text-text-soft'}`}>
            {it.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
