'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CONTENT, DIFF_LABEL, type ContentGame } from '@/lib/game-content';

function Options({ count, setCount, diff, setDiff, theme, setTheme, showDiff, counts }: { count: number; setCount: (n: number) => void; diff: number; setDiff: (n: number) => void; theme: string; setTheme: (s: string) => void; showDiff: boolean; counts: number[] }) {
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

/** Sadržaj dodaje Claude iz chata izravno u bazu (kao skice). AI generiranje i pregled skica su u „AI za igre”. */
export function AddContent({ game, showDiff }: { game: ContentGame; existingTitles?: string[]; showDiff: boolean }) {
  const router = useRouter();
  const [count, setCount] = useState(20);
  const [diff, setDiff] = useState(0);
  const [theme, setTheme] = useState('');
  const [copied, setCopied] = useState(false);

  const task = `Dodaj u bazu De Ligt Akademije ${count} novih zapisa za igru „${CONTENT[game].label}” (game = '${game}')${!showDiff ? '' : diff ? `, težina ${diff} (${DIFF_LABEL[diff]})` : ', mješavina težina'}${theme.trim() ? `, tema: ${theme.trim()}` : ''}. Drži se uputa iz projektnog dokumenta „Sadržaj igara” (claude/sadrzaj-igara.md): provjeri duplikate, provjeri činjenice i spremi kao skice (status 'draft', source 'claude').`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(task); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* preglednik ne da – tekst je vidljiv ispod */ }
  };

  return (
    <section className="card flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Dodaj sadržaj (Claude chat)</h2>
        <Link href="/admin/ai-igre" className="text-[14px] font-semibold text-red-text hover:underline">✦ AI generiranje i pregled →</Link>
      </div>
      <div className="flex flex-col gap-4">
        <p className="text-[14px] text-text-soft">Claude u tvom chatu (projekt „De Ligt Akademija”) ima pristup bazi i upute za svaku igru. Zapisi koje doda stižu kao <strong className="text-text">skice</strong> u „AI za igre” – zajedno ih provjerimo, a ti ih objaviš.</p>
        <Options count={count} setCount={setCount} diff={diff} setDiff={setDiff} theme={theme} setTheme={setTheme} showDiff={showDiff} counts={[10, 20, 30, 50]} />
        <p className="rounded-[12px] border border-line bg-bg p-3 text-[13px] leading-relaxed text-text-soft">{task}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={copy} className="btn-primary btn-sm">{copied ? '✓ Kopirano – zalijepi u Claude' : '📋 Kopiraj zadatak za Claude'}</button>
          <button type="button" onClick={() => router.refresh()} className="btn-ghost btn-sm">↻ Osvježi</button>
        </div>
      </div>
    </section>
  );
}
