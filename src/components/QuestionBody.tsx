import type { Question } from '@/lib/data';

export type Lineup = { title?: string; formation: string; players: { name: string; hidden?: boolean }[] };

type Props = { q: Pick<Question, 'prompt' | 'format' | 'image_url'> & { lineup?: Lineup | null }; reveal?: boolean; hits?: string[] };

const TITLE = 'h-display whitespace-pre-line text-[24px] leading-snug text-pretty md:text-[28px]';

// ───────── Karijera: "2003–2004 Brotnjo 14 (2)", "2004 → Željezničar (pos.) 14 (3)", "Reprezentacija: BiH 2005–2007, 5 (0)"
const CAREER_ROW = /^(\d{4}(?:\s*[–-]\s*\d{4})?)\s+(→\s*)?(.+?)\s+(\d+|–|-)\s*\((\d+|–|-)\)\s*$/;

function parseCareer(prompt: string) {
  const lines = prompt.split('\n').map((l) => l.trim()).filter(Boolean);
  const rows: { years: string; loan: boolean; club: string; apps: string; goals: string }[] = [];
  const other: string[] = [];
  let national = '';
  for (const l of lines) {
    const m = l.match(CAREER_ROW);
    if (m) rows.push({ years: m[1].replace(/\s/g, ''), loan: !!m[2] || /\(pos\.\)/.test(m[3]), club: m[3].replace(/\s*\(pos\.\)\s*/, '').trim(), apps: m[4], goals: m[5] });
    else if (/^reprezentacija/i.test(l)) national = l.replace(/^reprezentacija:\s*/i, '');
    else other.push(l);
  }
  return rows.length >= 3 ? { rows, national, other } : null;
}

function Career({ prompt }: { prompt: string }) {
  const c = parseCareer(prompt);
  if (!c) return <h1 className={TITLE}>{prompt}</h1>;
  const intro = c.other.filter((l) => !/^karijera/i.test(l));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="h-display text-[22px] leading-snug md:text-[26px]">Čija je ovo karijera?</h1>
      {intro.length > 0 && <p className="text-[15px] text-text-soft">{intro.join(' ')}</p>}
      <div className="overflow-hidden rounded-[16px] border border-line">
        <table className="w-full text-left text-[15px]">
          <thead className="bg-surface text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-3 py-2 font-semibold">Godine</th>
              <th className="px-3 py-2 font-semibold">Klub</th>
              <th className="px-3 py-2 text-right font-semibold">Nast.</th>
              <th className="px-3 py-2 text-right font-semibold">Gol.</th>
            </tr>
          </thead>
          <tbody>
            {c.rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted">{r.years}</td>
                <td className="px-3 py-2 font-semibold">
                  {r.loan && <span className="mr-1.5 text-muted">→</span>}
                  {r.club}
                  {r.loan && <span className="ml-2 rounded-full bg-surface-2 px-1.5 py-0.5 align-middle text-[11px] font-semibold text-muted">posudba</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-text-soft">{r.apps}</td>
                <td className="px-3 py-2 text-right tabular-nums text-text-soft">{r.goals}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {c.national && <div className="border-t border-line bg-surface/60 px-3 py-2 text-[14px] text-text-soft"><span className="text-muted">Reprezentacija:</span> <strong className="text-text">{c.national}</strong></div>}
      </div>
    </div>
  );
}

// ───────── Transfer put: "Transfer-put: A → B (pos.) → C. O kome je riječ?"
function parseTransfers(prompt: string) {
  const m = prompt.match(/transfer[- ]put:?\s*([\s\S]+?)(?:\.\s*(o kome[\s\S]*|tko[\s\S]*)|$)/i);
  if (!m) return null;
  const clubs = m[1].split('→').map((c) => c.trim()).filter(Boolean);
  if (clubs.length < 3) return null;
  return { clubs: clubs.map((c) => ({ name: c.replace(/\s*\(pos\.\)\s*/, ''), loan: /\(pos\.\)/.test(c) })), ask: m[2]?.trim() || 'O kome je riječ?' };
}

function Transfers({ prompt }: { prompt: string }) {
  const t = parseTransfers(prompt);
  if (!t) return <h1 className={TITLE}>{prompt}</h1>;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="h-display text-[22px] leading-snug md:text-[26px]">{t.ask}</h1>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
        {t.clubs.map((c, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className={`rounded-[10px] border px-2.5 py-1.5 text-[14px] font-semibold ${c.loan ? 'border-dashed border-line-strong text-text-soft' : 'border-line bg-surface'}`}>
              {c.name}
              {c.loan && <span className="ml-1.5 text-[11px] font-semibold text-muted">pos.</span>}
            </span>
            {i < t.clubs.length - 1 && <span aria-hidden className="text-[13px] text-muted">→</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ───────── Postava: igralište s rasporedom; skriveni igrači su "?" dok se ne otkriju
function Pitch({ lineup, prompt, reveal, hits = [] }: { lineup: Lineup; prompt: string; reveal?: boolean; hits?: string[] }) {
  const lines = [1, ...lineup.formation.split('-').map((n) => Number(n) || 0)];
  const rows: Lineup['players'][] = [];
  let k = 0;
  for (const n of lines) {
    rows.push(lineup.players.slice(k, k + n));
    k += n;
  }
  const hitSet = new Set(hits.map((h) => h.toLowerCase()));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="h-display text-[22px] leading-snug md:text-[26px]">{prompt}</h1>
      <div className="relative overflow-hidden rounded-[18px] border border-ok/20 bg-[linear-gradient(180deg,#15382a_0%,#123024_100%)] px-2 py-5">
        <div aria-hidden className="pointer-events-none absolute inset-3 rounded-[10px] border border-white/15" />
        <div aria-hidden className="pointer-events-none absolute inset-x-3 top-1/2 border-t border-white/15" />
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" />
        <div aria-hidden className="pointer-events-none absolute bottom-3 left-1/2 h-12 w-36 -translate-x-1/2 border border-b-0 border-white/15" />
        <div className="relative flex flex-col-reverse gap-4">
          {rows.map((row, i) => (
            <div key={i} className="flex justify-around gap-1">
              {row.map((p, j) => {
                const hidden = p.hidden && !reveal;
                const got = p.hidden && reveal && hitSet.has(p.name.toLowerCase());
                return (
                  <div key={j} className="flex w-[22%] max-w-[92px] flex-col items-center gap-1 text-center">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-[14px] font-bold ${p.hidden ? (reveal ? (got ? 'border-ok bg-ok/25 text-ok' : 'border-warn bg-warn/20 text-warn') : 'border-red-text bg-red/30 text-white') : 'border-white/70 bg-white/90 text-[#123024]'}`}>
                      {hidden ? '?' : i === 0 ? 'GK' : ''}
                    </span>
                    <span className={`text-[11.5px] font-semibold leading-tight ${hidden ? 'text-red-text' : 'text-white/90'}`}>{hidden ? '???' : p.name}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {lineup.title && <p className="relative mt-4 text-center text-[12px] text-white/60">{lineup.title} · {lineup.formation}</p>}
      </div>
    </div>
  );
}

/** Tekst pitanja prikazan prema formatu: tablica karijere, lanac transfera, igralište za postavu, slika. */
export function QuestionBody({ q, reveal, hits }: Props) {
  if (q.format === 'Karijera') return <Career prompt={q.prompt} />;
  if (q.format === 'Transfer put') return <Transfers prompt={q.prompt} />;
  if (q.format === 'Postava' && q.lineup?.players?.length) return <Pitch lineup={q.lineup} prompt={q.prompt} reveal={reveal} hits={hits} />;
  return (
    <div className="flex flex-col gap-4">
      <h1 className={TITLE}>{q.prompt}</h1>
      {q.image_url && (
        <figure className="flex flex-col gap-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={q.image_url} alt="Slika uz pitanje" className="max-h-[340px] w-full rounded-[18px] bg-surface object-cover" />
          {q.image_url.includes('wikimedia.org') && <figcaption className="text-[11px] text-muted">Slika: Wikimedia Commons (slobodna licenca)</figcaption>}
        </figure>
      )}
    </div>
  );
}
