'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { claudeBrief, DIFF_LABEL, parseImport, type ContentGame } from '@/lib/game-content';
import { generateItems, importItems, type ImportResult } from '../actions';

const COUNTS = [10, 20, 30, 50];

function Result({ r }: { r: ImportResult | null }) {
  if (!r) return null;
  return (
    <div role="status" className="flex flex-col gap-1 text-[14px]">
      {r.ok && <p className="text-ok">✓ {r.ok}</p>}
      {r.error && <p className="text-red-text">{r.error}</p>}
      {!!r.dup?.length && <p className="text-muted">Preskočeno {r.dup.length} koji već postoje.</p>}
      {!!r.bad?.length && <p className="text-warn">Neispravno {r.bad.length}: {r.bad.slice(0, 4).map((b) => `#${b.i} ${b.why}`).join('; ')}{r.bad.length > 4 ? ' …' : ''}</p>}
    </div>
  );
}

function Options({ count, setCount, diff, setDiff, theme, setTheme, showDiff, counts = COUNTS }: { count: number; setCount: (n: number) => void; diff: number; setDiff: (n: number) => void; theme: string; setTheme: (s: string) => void; showDiff: boolean; counts?: number[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[auto_auto_1fr]">
      <label className="flex flex-col gap-1.5"><span className="label">Koliko</span>
        <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="field py-2.5">{counts.map((c) => <option key={c} value={c}>{c}</option>)}</select>
      </label>
      {showDiff && (
        <label className="flex flex-col gap-1.5"><span className="label">Težina</span>
          <select value={diff} onChange={(e) => setDiff(Number(e.target.value))} className="field py-2.5"><option value={0}>Mješano</option>{[1, 2, 3].map((d) => <option key={d} value={d}>{DIFF_LABEL[d]}</option>)}</select>
        </label>
      )}
      <label className="flex flex-col gap-1.5"><span className="label">Tema (nije obavezno)</span>
        <input value={theme} onChange={(e) => setTheme(e.target.value)} maxLength={120} placeholder="npr. HNL i hrvatska reprezentacija" className="field py-2.5" />
      </label>
    </div>
  );
}

export function AddContent({ game, existingTitles, existingKeys, showDiff }: { game: ContentGame; existingTitles: string[]; existingKeys: string[]; showDiff: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<'claude' | 'ai'>('claude');
  const [count, setCount] = useState(20);
  const [diff, setDiff] = useState(0);
  const [theme, setTheme] = useState('');
  const [copied, setCopied] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  const [text, setText] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();

  const brief = claudeBrief(game, { count, diff: diff || undefined, theme: theme || undefined, existing: existingTitles });
  const check = useMemo(() => (text.trim() ? parseImport(game, text, new Set(existingKeys)) : null), [text, game, existingKeys]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(brief); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setShowBrief(true); }
  };
  const doImport = (publish: boolean) => start(async () => {
    const r = await importItems(game, text, publish);
    setResult(r);
    if (r.ok) { setText(''); router.refresh(); }
  });
  const doGenerate = () => start(async () => {
    setResult(null);
    const r = await generateItems(game, count, diff, theme);
    setResult(r);
    if (r.ok) router.refresh();
  });

  return (
    <section className="card flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Dodaj sadržaj</h2>
        <div role="tablist" aria-label="Način" className="segmented">
          <button type="button" role="tab" aria-selected={tab === 'claude'} onClick={() => { setTab('claude'); setResult(null); }}>Iz Claude chata</button>
          <button type="button" role="tab" aria-selected={tab === 'ai'} onClick={() => { setTab('ai'); setResult(null); }}>✦ AI ovdje</button>
        </div>
      </div>

      {tab === 'claude' ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <p className="text-[14px] text-text-soft"><strong className="text-text">1.</strong> Odaberi što želiš i kopiraj upute. U njima su format, pravila, primjer i popis onoga što već postoji (da se ne ponavlja).</p>
            <Options count={count} setCount={setCount} diff={diff} setDiff={setDiff} theme={theme} setTheme={setTheme} showDiff={showDiff} />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={copy} className="btn-primary btn-sm">{copied ? '✓ Kopirano – zalijepi u Claude' : '📋 Kopiraj upute za Claude'}</button>
              <button type="button" onClick={() => setShowBrief((x) => !x)} className="text-[13px] text-muted underline hover:text-text">{showBrief ? 'Sakrij upute' : 'Pogledaj upute'}</button>
            </div>
            {showBrief && <pre className="max-h-[320px] overflow-auto whitespace-pre-wrap rounded-[12px] border border-line bg-bg p-3 text-[12px] leading-relaxed text-text-soft">{brief}</pre>}
          </div>
          <div className="flex flex-col gap-3">
            <label htmlFor="paste" className="text-[14px] text-text-soft"><strong className="text-text">2.</strong> Zalijepi Claudeov odgovor (JSON). Provjera je odmah, prije spremanja.</label>
            <textarea id="paste" value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} rows={7} spellCheck={false} placeholder='[ { … }, { … } ]' className="field font-mono text-[13px]" />
            {check && ('error' in check ? (
              <p className="text-[14px] text-warn">{check.error}</p>
            ) : (
              <div className="flex flex-col gap-1.5 text-[14px]">
                <p><span className="font-semibold text-ok">{check.ok.length} ispravno</span>{check.dup.length > 0 && <span className="text-muted"> · {check.dup.length} već postoji</span>}{check.bad.length > 0 && <span className="text-warn"> · {check.bad.length} neispravno</span>} <span className="text-muted">od {check.total}</span></p>
                {check.bad.length > 0 && <ul className="text-[13px] text-warn">{check.bad.slice(0, 6).map((b) => <li key={b.i}>#{b.i}: {b.why}</li>)}{check.bad.length > 6 && <li>… i još {check.bad.length - 6}</li>}</ul>}
              </div>
            ))}
            <div className="flex flex-wrap gap-2.5">
              <button type="button" disabled={pending || !check || 'error' in check || !check.ok.length} onClick={() => doImport(false)} className="btn-primary btn-sm">{pending ? 'Spremam…' : 'Uvezi kao skice'}</button>
              <button type="button" disabled={pending || !check || 'error' in check || !check.ok.length} onClick={() => doImport(true)} className="btn-ghost btn-sm">Uvezi i odmah objavi</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-[14px] text-text-soft">AI ovdje napiše nove zapise prema istim pravilima. Spremaju se kao <strong className="text-text">skice</strong> – pregledaj ih prije objave. Traje do 1–2 minute.</p>
          <Options count={count} setCount={setCount} diff={diff} setDiff={setDiff} theme={theme} setTheme={setTheme} showDiff={showDiff} counts={[5, 10, 15, 25]} />
          <button type="button" disabled={pending} onClick={doGenerate} className="btn-primary btn-sm w-fit">{pending ? 'AI piše…' : '✦ Generiraj'}</button>
        </div>
      )}
      <Result r={result} />
    </section>
  );
}
