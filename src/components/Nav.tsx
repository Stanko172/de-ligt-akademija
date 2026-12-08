'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  trening: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  ekipa: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><circle cx="17.5" cy="9" r="2.5" /><path d="M16.5 14.6c2.5.2 4.3 2 5 5" /></>),
  kviz: (<><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></>),
  igre: (<><circle cx="12" cy="12" r="9" /><path d="M12 7l3 2.2-1.1 3.6h-3.8L9 9.2zM12 3v4M21 10.5l-6-1.3M17.5 19l-3.6-6.2M6.5 19l3.6-6.2M3 10.5l6-1.3" /></>),
  profil: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>),
  admin: (<><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" /></>),
};

export const MAIN_ITEMS = [
  { href: '/', label: 'Početna', icon: 'home' },
  { href: '/trening', label: 'Trening', icon: 'trening' },
  { href: '/kviz', label: 'Kviz', icon: 'kviz' },
  { href: '/igre', label: 'Igre', icon: 'igre' },
  { href: '/ekipa', label: 'Ekipa', icon: 'ekipa' },
];

function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

function isActive(path: string, href: string) {
  return href === '/' ? path === '/' : path.startsWith(href);
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Glavna navigacija" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-bg/95 px-2 pb-[max(env(safe-area-inset-bottom),12px)] pt-2 backdrop-blur md:hidden">
      {MAIN_ITEMS.map((it) => {
        const active = isActive(path, it.href);
        return (
          <Link key={it.href} href={it.href} aria-current={active ? 'page' : undefined}
            className={`group flex min-h-[52px] flex-col items-center justify-center gap-1 text-[12px] transition-colors duration-200 ${active ? 'font-semibold text-red-text' : 'text-muted'}`}>
            <span className={`flex h-8 w-12 items-center justify-center rounded-full transition-[background-color,transform] duration-300 ease-[var(--ease-spring)] group-active:scale-90 ${active ? 'bg-red/15' : 'bg-transparent'}`}>
              <Icon name={it.icon} />
            </span>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SideNav({ isAdmin, name, team }: { isAdmin: boolean; name: string; team?: string | null }) {
  const path = usePathname();
  const link = (it: { href: string; label: string; icon: string }) => {
    const active = isActive(path, it.href);
    return (
      <Link key={it.href} href={it.href} aria-current={active ? 'page' : undefined}
        className={`flex min-h-[42px] items-center gap-3 rounded-[10px] px-3 text-[15px] transition-colors duration-150 active:bg-surface-2 ${active ? 'bg-surface font-semibold text-text' : 'text-text-soft hover:bg-surface/60 hover:text-text'}`}>
        <span className={active ? 'text-red-text' : 'text-muted'}><Icon name={it.icon} size={19} /></span>
        {it.label}
      </Link>
    );
  };
  return (
    <aside className="sticky top-0 hidden h-dvh w-[236px] shrink-0 flex-col border-r border-line px-3 py-7 md:flex">
      <div className="mb-7 px-3">
        <div className="h-display text-[19px]">De Ligt Akademija</div>
        <div className="text-[13px] text-muted">{team ?? "Bez ekipe"}</div>
      </div>
      <nav aria-label="Glavna navigacija" className="flex flex-col gap-0.5">{MAIN_ITEMS.map(link)}</nav>
      <div className="flex-1" />
      <div className="flex flex-col gap-0.5 border-t border-line pt-3">
        {isAdmin && link({ href: '/admin', label: 'Upravljanje', icon: 'admin' })}
        <Link href="/profil" aria-current={isActive(path, '/profil') ? 'page' : undefined}
          className={`flex min-h-[52px] items-center gap-3 rounded-[10px] px-2.5 text-text transition-colors ${isActive(path, '/profil') ? 'bg-surface' : 'hover:bg-surface/60'}`}>
          <span aria-hidden className="h-display flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-[14px] text-red-text">{name.charAt(0).toUpperCase()}</span>
          <span className="flex flex-col leading-tight">
            <span className="text-[14px] font-semibold">{name}</span>
            <span className="text-[12px] text-muted">Profil</span>
          </span>
        </Link>
      </div>
    </aside>
  );
}
