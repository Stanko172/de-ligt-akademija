'use client';

import { useState } from 'react';
import type { Question } from '@/lib/data';

export type Lineup = { title?: string; formation: string; players: { name: string; number?: number; hidden?: boolean }[] };

type Props = { q: Pick<Question, 'prompt' | 'format' | 'image_url'> & Partial<Pick<Question, 'list_items' | 'revealed_item'>> & { lineup?: Lineup | null }; reveal?: boolean; hits?: string[] };

const TITLE = 'h-display whitespace-pre-line text-[24px] leading-snug text-pretty md:text-[28px]';

// ───────── Karijera (kao infobox na Wikipediji): "2003–2004 Brotnjo 14 (2)", "2004 → Željezničar (pos.) 14 (3)",
// pa red "Reprezentacija:" i selekcije istim oblikom ("2004–2006 Hrvatska U-21 12 (3)"). Stari oblik "Reprezentacija: BiH 2005–2007, 5 (0)" i dalje radi.
const CAREER_ROW = /^(\d{4}(?:\s*[–-]\s*(?:\d{4})?)?)\s+(→\s*)?(.+?)\s+(\d+|–|-)\s*\((\d+|–|-)\)\s*$/;
type CRow = { years: string; loan: boolean; club: string; apps: string; goals: string };

function parseCareer(prompt: string) {
  const lines = prompt.split('\n').map((l) => l.trim()).filter(Boolean);
  const clubs: CRow[] = [];
  const national: CRow[] = [];
  const other: string[] = [];
  let legacyNational = '';
  let inNational = false;
  for (const l of lines) {
    if (/^reprezentacij[ae]\s*:?\s*$/i.test(l)) {
      inNational = true;
      continue;
    }
    const m = l.match(CAREER_ROW);
    if (m) {
      const row = { years: m[1].replace(/\s/g, ''), loan: !!m[2] || /\(pos\.\)/.test(m[3]), club: m[3].replace(/\s*\(pos\.\)\s*/, '').trim(), apps: m[4], goals: m[5] };
      (inNational ? national : clubs).push(row);
    } else if (/^reprezentacija:/i.test(l)) legacyNational = l.replace(/^reprezentacija:\s*/i, '');
    else if (!/^karijera/i.test(l) && !/^(o kome je riječ|tko je to|čija je ovo karijera)\??$/i.test(l)) other.push(l);
  }
  return clubs.length >= 3 ? { clubs, national, legacyNational, other } : null;
}

function CareerRows({ rows }: { rows: CRow[] }) {
  return (
    <>
      {rows.map((r, i) => (
        <tr key={i} className="border-t border-line">
          <td className="whitespace-nowrap py-1.5 pl-2.5 pr-1.5 align-top text-[12.5px] tabular-nums text-muted sm:px-3 sm:text-[14px]">{r.years}</td>
          <td className="px-1.5 py-1.5 align-top font-semibold [overflow-wrap:anywhere] sm:px-3">
            {r.loan && <span className="mr-1 text-muted">→</span>}
            {r.club}
            {r.loan && <span className="ml-1.5 text-[12px] font-normal text-muted"><span className="sm:hidden">(pos.)</span><span className="hidden sm:inline">(posudba)</span></span>}
          </td>
          <td className="whitespace-nowrap px-1.5 py-1.5 text-right align-top tabular-nums text-text-soft sm:px-3">{r.apps}</td>
          <td className="whitespace-nowrap py-1.5 pl-1 pr-2.5 text-right align-top tabular-nums text-text-soft sm:px-3">({r.goals})</td>
        </tr>
      ))}
    </>
  );
}

function Career({ prompt }: { prompt: string }) {
  const c = parseCareer(prompt);
  if (!c) return <h1 className={TITLE}>{prompt}</h1>;
  const head = (label: string) => (
    <tr className="bg-surface-2/70">
      <th colSpan={4} className="px-3 py-1.5 text-center text-[12px] font-semibold uppercase tracking-wider text-text-soft">{label}</th>
    </tr>
  );
  return (
    <div className="flex flex-col gap-4">
      <h1 className="h-display text-[22px] leading-snug md:text-[26px]">Čija je ovo karijera?</h1>
      {c.other.length > 0 && <p className="text-[15px] text-text-soft">{c.other.join(' ')}</p>}
      <div className="overflow-x-auto rounded-[14px] border border-line">
        <table className="w-full text-left text-[14px] sm:text-[14.5px]">
          <thead className="text-[11px] uppercase tracking-wider text-muted">
            {head('Seniorska karijera')}
            <tr className="bg-surface">
              <th className="py-1.5 pl-2.5 pr-1.5 font-semibold sm:px-3">Godine</th>
              <th className="px-1.5 py-1.5 font-semibold sm:px-3">Klub</th>
              <th className="px-1.5 py-1.5 text-right font-semibold sm:px-3">Nast.</th>
              <th className="py-1.5 pl-1 pr-2.5 text-right font-semibold sm:px-3">(Gol.)</th>
            </tr>
          </thead>
          <tbody>
            <CareerRows rows={c.clubs} />
            {c.national.length > 0 && (
              <>
                {head('Reprezentacija')}
                <CareerRows rows={c.national} />
              </>
            )}
          </tbody>
        </table>
        {c.legacyNational && !c.national.length && (
          <div className="border-t border-line bg-surface/60 px-3 py-2 text-[14px] text-text-soft">
            <span className="text-muted">Reprezentacija:</span> <strong className="text-text">{c.legacyNational}</strong>
          </div>
        )}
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
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-[14px] font-bold tabular-nums ${p.hidden ? (reveal ? (got ? 'border-ok bg-ok/25 text-ok' : 'border-warn bg-warn/20 text-warn') : 'border-red-text bg-red/30 text-white') : 'border-white/70 bg-white/90 text-[#123024]'}`}>
                      {p.number ?? (hidden ? '?' : '')}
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

// ───────── Asocijacija (kao na pub kvizu): 4 stupca (A–D) po 4 pojma, najteži prvi; svaki stupac ima rješenje,
// a 4 rješenja vode do konačnog. Zapis: "A: pojam · pojam · pojam · pojam" (stari zapis sa zarezima i dalje radi).
export function assocColumns(prompt: string) {
  return prompt
    .split('\n')
    .map((l) => l.trim())
    .flatMap((l) => {
      const m = l.match(/^([A-D])\s*[:)]\s*(.+)$/);
      if (!m) return [];
      const sep = m[2].includes('·') ? /\s*·\s*/ : /,\s*(?![^()]*\))/;
      return [{ label: m[1], terms: m[2].split(sep).map((t) => t.trim()).filter(Boolean) }];
    });
}

function Association({ prompt, solutions, reveal }: { prompt: string; solutions: string[]; reveal?: boolean }) {
  const cols = assocColumns(prompt);
  if (cols.length < 2) {
    // stari oblik: nekoliko pojmova za jedno rješenje
    const terms = prompt.split('\n').flatMap((l) => {
      const m = l.trim().match(/^\d+[).]\s*(.+)$/);
      return m ? [m[1]] : [];
    });
    if (terms.length < 2) return <h1 className={TITLE}>{prompt}</h1>;
    return (
      <div className="flex flex-col gap-4">
        <h1 className="h-display text-[22px] leading-snug md:text-[26px]">Što ih povezuje?</h1>
        <div className="grid grid-cols-2 gap-2">
          {terms.map((t, i) => (
            <div key={i} className="flex min-h-[64px] items-center justify-center rounded-[14px] border border-line bg-surface px-3 py-2.5 text-center text-[15px] font-semibold leading-snug">{t}</div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="h-display text-[22px] leading-snug md:text-[26px]">Asocijacija</h1>
      {(() => {
        const hint = prompt.split('\n').map((l) => l.trim()).filter((l) => l && !/^[A-D]\s*[:)]/.test(l) && !/^asocijacija:?$/i.test(l)).join(' ').replace(/^asocijacija\s*[–:-]\s*/i, '');
        return hint ? <p className="-mt-2 text-[14.5px] leading-snug text-text-soft">{hint}</p> : null;
      })()}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {cols.map((c, k) => (
          <div key={c.label} className="flex flex-col gap-1.5">
            {c.terms.map((t, i) => (
              <span key={i} className="flex min-h-[44px] items-center justify-center rounded-[10px] border border-line bg-surface px-2 py-1.5 text-center text-[13px] font-semibold leading-tight">
                <span className="mr-1.5 text-[10px] font-bold text-muted">{c.label}{i + 1}</span>
                {t}
              </span>
            ))}
            <span
              className={`flex min-h-[40px] items-center justify-center rounded-[10px] px-2 text-center text-[13px] font-bold ${reveal && solutions[k] ? 'bg-red/20 text-text' : 'border border-dashed border-red/40 text-red-text'}`}
            >
              {reveal && solutions[k] ? solutions[k] : `${c.label} = ?`}
            </span>
          </div>
        ))}
      </div>
      {!reveal && <div className="rounded-[12px] border-2 border-dashed border-red/40 py-2.5 text-center text-[14px] font-bold text-red-text">Konačno rješenje = ?</div>}
    </div>
  );
}

// ───────── Tragovi: jedan po jedan, od najtežeg prema najlakšem
function parseClues(prompt: string) {
  const lines = prompt.split('\n').map((l) => l.trim()).filter(Boolean);
  const clues = lines.flatMap((l) => {
    const m = l.match(/^\d+[).]\s*(.+)$/);
    return m ? [m[1]] : [];
  });
  if (clues.length < 2) return null;
  const head = lines.filter((l) => !/^\d+[).]/.test(l)).join(' ');
  return { title: head.replace(/^tragovi\s*[–:-]?\s*/i, '').trim() || 'Tko je to?', clues };
}

function Clues({ prompt, reveal }: { prompt: string; reveal?: boolean }) {
  const c = parseClues(prompt);
  const [shown, setShown] = useState(1);
  if (!c) return <h1 className={TITLE}>{prompt}</h1>;
  const n = reveal ? c.clues.length : shown;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="h-display text-[22px] leading-snug md:text-[26px]">{c.title}</h1>
      <ol className="flex flex-col gap-2">
        {c.clues.map((t, i) => (
          <li
            key={i}
            className={`flex gap-3 rounded-[14px] border px-3.5 py-3 transition-all ${i < n ? 'border-line bg-surface animate-enter' : 'border-dashed border-line-strong'}`}
          >
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${i < n ? 'bg-red/25 text-red-text' : 'bg-surface-2 text-muted'}`}>{i + 1}</span>
            <span className={`text-[15.5px] leading-snug ${i < n ? '' : 'select-none text-muted'}`}>{i < n ? t : `Trag ${i + 1} – ${i === c.clues.length - 1 ? 'najlakši' : 'lakši'}`}</span>
          </li>
        ))}
      </ol>
      {!reveal && shown < c.clues.length && (
        <button type="button" onClick={() => setShown((s) => s + 1)} className="btn-ghost btn-sm self-start">
          Otkrij trag {shown + 1}
        </button>
      )}
    </div>
  );
}

// ───────── Nabrajanje / Damoklov mač: koliko stavki, i otkrivene stavke
function ListPrompt({ prompt, total, revealed }: { prompt: string; total: number; revealed: string[] }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={TITLE}>{prompt}</h1>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-red/20 px-3 py-1 text-[13px] font-bold text-red-text">{total} stavki</span>
        {revealed.map((r) => (
          <span key={r} className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] font-semibold">
            <span className="mr-1 text-ok">✓</span>
            {r}
          </span>
        ))}
        {revealed.length > 0 && <span className="text-[12px] text-muted">otkriveno</span>}
      </div>
    </div>
  );
}

/** Otkrivene stavke Damoklovog mača ("Hertha, 1860 München"). */
export function revealedItems(r?: string | null) {
  return (r ?? '').split(',').map((x) => x.trim()).filter(Boolean);
}

/** Tekst pitanja prikazan prema formatu: tablica karijere, lanac transfera, igralište za postavu, slika. */
export function QuestionBody({ q, reveal, hits }: Props) {
  if (q.format === 'Karijera') return <Career prompt={q.prompt} />;
  if (q.format === 'Transfer put') return <Transfers prompt={q.prompt} />;
  if (q.format === 'Postava' && q.lineup?.players?.length) return <Pitch lineup={q.lineup} prompt={q.prompt} reveal={reveal} hits={hits} />;
  if (q.format === 'Asocijacija') return <Association prompt={q.prompt} solutions={(q.list_items ?? []).map((x) => x.answer)} reveal={reveal} />;
  if (q.format === 'Tragovi') return <Clues prompt={q.prompt} reveal={reveal} />;
  if ((q.format === 'Nabrajanje' || q.format === 'Damoklov mač') && q.list_items?.length)
    return <ListPrompt prompt={q.prompt} total={q.list_items.length} revealed={revealedItems(q.revealed_item)} />;
  return (
    <div className="flex flex-col gap-4">
      <h1 className={TITLE}>{q.prompt}</h1>
      {q.image_url && (
        <figure className="flex flex-col gap-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={q.image_url} alt="Slika uz pitanje" className="max-h-[340px] w-full rounded-[18px] bg-white/95 object-contain p-4" />
          {(q.image_url.includes('wikimedia.org') || q.image_url.includes('/storage/v1/object/public/slike/')) && <figcaption className="text-[11px] text-muted">Slika: Wikimedia Commons (slobodna licenca)</figcaption>}
        </figure>
      )}
    </div>
  );
}
