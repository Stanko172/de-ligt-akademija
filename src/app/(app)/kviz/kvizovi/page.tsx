import Link from 'next/link';
import { Avatar } from '@/components/ui';
import { requireMember } from '@/lib/auth';
import { KINDS } from '@/lib/kinds';
import { libraryList, type LibraryItem } from '@/lib/team-quiz';

export const dynamic = 'force-dynamic';

type SP = { t?: string; s?: string; v?: string; d?: string; n?: string; a?: string; q?: string };

const TABS = [
  { id: 'ekipa', label: '👥 Ekipa' },
  { id: 'javni', label: '🌍 Javni' },
  { id: 'odigrani', label: '✓ Odigrani' },
] as const;
const SORTS = [
  { id: 'novo', label: 'Novo' },
  { id: 'popularno', label: 'Popularno' },
  { id: 'najbolje', label: 'Najbolje ocijenjeno' },
] as const;
const LENGTHS = [
  { id: 'kratki', label: 'do 5 pitanja', ok: (n: number) => n <= 5 },
  { id: 'srednji', label: '6–10', ok: (n: number) => n >= 6 && n <= 10 },
  { id: 'dugi', label: '11+', ok: (n: number) => n >= 11 },
] as const;

/** Wilsonova donja granica – pošteno "najbolje ocijenjeno" i kad kviz ima malo ocjena. */
function wilson(up: number, down: number) {
  const n = up + down;
  if (!n) return 0;
  const z = 1.64;
  const p = up / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n);
}

export default async function Kvizovi({ searchParams }: { searchParams: Promise<SP> }) {
  const { profile } = await requireMember();
  const sp = await searchParams;
  const tab = (TABS.find((t) => t.id === sp.t)?.id ?? (profile.team_id ? 'ekipa' : 'javni')) as (typeof TABS)[number]['id'];
  const sort = (SORTS.find((x) => x.id === sp.s)?.id ?? 'novo') as (typeof SORTS)[number]['id'];
  const all = await libraryList(profile.id, profile.team_id);
  const q = (sp.q ?? '').trim().toLowerCase();

  let list: LibraryItem[] = all.filter((z) =>
    tab === 'ekipa' ? z.ownTeam : tab === 'javni' ? z.visibility === 'public' && !z.ownTeam : z.myScore != null,
  );
  if (tab === 'javni' && sp.a !== '1') list = list.filter((z) => !z.archived);
  if (sp.v && (KINDS as readonly string[]).includes(sp.v)) list = list.filter((z) => z.kinds.includes(sp.v!));
  const len = LENGTHS.find((l) => l.id === sp.d);
  if (len) list = list.filter((z) => len.ok(z.questions));
  if (sp.n === '1') list = list.filter((z) => z.myScore == null && !z.mine);
  if (q) list = list.filter((z) => z.title.toLowerCase().includes(q) || (z.author ?? '').toLowerCase().includes(q));
  list.sort((a, b) =>
    sort === 'popularno' ? b.playsWeek - a.playsWeek || b.plays - a.plays
      : sort === 'najbolje' ? wilson(b.likes, b.dislikes) - wilson(a.likes, a.dislikes) || b.plays - a.plays
        : b.publishedAt.localeCompare(a.publishedAt),
  );
  const archivedCount = all.filter((z) => z.visibility === 'public' && !z.ownTeam && z.archived).length;

  const href = (patch: Partial<SP>) => {
    const next = { ...sp, ...patch } as Record<string, string | undefined>;
    const p = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    return `/kviz/kvizovi${p.size ? `?${p}` : ''}`;
  };
  const Chip = ({ on, to, children }: { on: boolean; to: string; children: React.ReactNode }) => (
    <Link href={to} scroll={false} aria-current={on ? 'true' : undefined} className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold ${on ? 'border-red-text bg-red/10 text-text' : 'border-line-strong text-text-soft hover:text-text'}`}>{children}</Link>
  );

  return (
    <div className="flex flex-col gap-5">
      <Link href="/kviz" className="w-fit text-[14px] text-muted hover:text-text">← Kviz</Link>
      <header className="flex items-end justify-between gap-3">
        <h1 className="h-display text-[28px] leading-tight">Kvizovi</h1>
        <Link href="/kviz/novi" className="btn-primary btn-sm">+ Napravi</Link>
      </header>

      <nav aria-label="Vrsta popisa" className="segmented">
        {TABS.map((t) => (
          <Link key={t.id} href={href({ t: t.id, a: undefined })} scroll={false} aria-selected={tab === t.id} className="segment">{t.label}</Link>
        ))}
      </nav>

      <form className="flex gap-2" action="/kviz/kvizovi">
        <input type="hidden" name="t" value={tab} />
        {sp.s && <input type="hidden" name="s" value={sp.s} />}
        <input name="q" defaultValue={sp.q} placeholder="Traži po naslovu ili autoru" aria-label="Traži kvizove" className="field min-h-11 flex-1 bg-surface" />
        <button className="btn-ghost btn-sm">Traži</button>
      </form>

      <div className="-mx-5 flex flex-col gap-2 px-5">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {SORTS.map((x) => <Chip key={x.id} on={sort === x.id} to={href({ s: x.id === 'novo' ? undefined : x.id })}>{x.label}</Chip>)}
          <span aria-hidden className="mx-1 w-px shrink-0 bg-line" />
          <Chip on={sp.n === '1'} to={href({ n: sp.n === '1' ? undefined : '1' })}>Neodigrani</Chip>
          {LENGTHS.map((l) => <Chip key={l.id} on={sp.d === l.id} to={href({ d: sp.d === l.id ? undefined : l.id })}>{l.label}</Chip>)}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Chip on={!sp.v} to={href({ v: undefined })}>Sve vrste</Chip>
          {KINDS.map((k) => <Chip key={k} on={sp.v === k} to={href({ v: sp.v === k ? undefined : k })}>{k}</Chip>)}
        </div>
      </div>

      {list.length ? (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {list.map((z) => (
            <li key={z.id}>
              <Link href={`/kviz/ekipa/${z.id}`} className="card card-link flex h-full flex-col gap-3 p-4 text-text">
                <span className="flex items-center gap-2.5">
                  {z.author ? <Avatar name={z.author} size={32} /> : null}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[13px] font-semibold">{z.author ?? 'Nepoznat'}</span>
                    {!z.ownTeam && z.team && <span className="truncate text-[11px] text-muted">{z.team}</span>}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${z.myScore != null ? 'bg-ok/15 text-ok' : z.mine ? 'bg-surface-2 text-muted' : 'bg-red/15 text-red-text'}`}>
                    {z.myScore != null ? `✓ ${z.myScore} b` : z.mine ? 'Tvoj' : 'Igraj'}
                  </span>
                </span>
                <span className="line-clamp-2 text-[16px] font-semibold leading-snug">{z.title}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
                  <span>{z.questions} pitanja</span>
                  <span>▶ {z.plays}</span>
                  {z.likes + z.dislikes > 0 && <span>👍 {z.likes} · 👎 {z.dislikes}</span>}
                  {z.visibility === 'public' && z.ownTeam && <span>🌍 javni</span>}
                  {z.archived && <span>arhiva</span>}
                </span>
                {z.kinds.length > 0 && <span className="flex flex-wrap gap-1">{z.kinds.slice(0, 4).map((k) => <span key={k} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-text-soft">{k}</span>)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card flex flex-col items-center gap-2 py-10 text-center">
          <span aria-hidden className="text-[30px]">🗂️</span>
          <p className="text-[15px] font-semibold">Ništa ne odgovara filtrima</p>
          <p className="text-[13px] text-muted">{tab === 'ekipa' ? 'Napravi prvi kviz za ekipu.' : 'Probaj drugu vrstu ili makni filtre.'}</p>
        </div>
      )}

      {tab === 'javni' && archivedCount > 0 && sp.a !== '1' && (
        <Link href={href({ a: '1' })} className="text-center text-[13px] text-muted underline">Prikaži i arhivu ({archivedCount}) – javni kvizovi koje nitko nije igrao {60} dana</Link>
      )}
    </div>
  );
}
