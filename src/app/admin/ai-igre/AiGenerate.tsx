'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { CONTENT, CONTENT_GAMES, DIFF_LABEL, type ContentGame } from '@/lib/game-content';
import { generateItems, verifyBingoStep, type ImportResult } from '../igre/actions';

/** AI piše novi sadržaj za odabranu igru; sve ide u „Za pregled” (skice) dok ga ne objaviš. */
export function AiGenerate() {
  const router = useRouter();
  const [game, setGame] = useState<ContentGame>('redoslijed');
  const [count, setCount] = useState(10);
  const [diff, setDiff] = useState(0);
  const [theme, setTheme] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [checking, setChecking] = useState('');
  const [pending, start] = useTransition();
  const showDiff = game !== 'visanize' && game !== 'bingo';

  const go = () =>
    start(async () => {
      setResult(null);
      const r = await generateItems(game, count, showDiff ? diff : 0, theme);
      setResult(r);
      // Bingo: novi igrači se odmah provjere s Wikipedije i Wikidate (klubovi, lige, trofeji)
      if (r.ok && game === 'bingo') {
        setChecking('Provjeravam igrače s Wikipedije…');
        for (let i = 0; i < 60; i++) {
          const v = await verifyBingoStep();
          if (v.error || !v.done || !v.left) break;
          setChecking(`Provjeravam igrače s Wikipedije… još ${v.left}`);
        }
        setChecking('');
      }
      if (r.ok) router.refresh();
    });

  return (
    <section className="card flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-[17px] font-semibold">✦ Generiraj s AI</h2>
        <p className="text-[14px] text-text-soft">
          AI napiše nove zapise po pravilima igre. Sve ide u <strong className="text-text">Za pregled</strong>, a u igru tek kad objaviš.
          Bingo igrače aplikacija odmah sama provjeri s Wikipedije. Traje 1–2 minute.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[auto_auto_auto_1fr]">
        <label className="flex flex-col gap-1.5">
          <span className="label">Igra</span>
          <select value={game} onChange={(e) => setGame(e.target.value as ContentGame)} className="field py-2.5">
            {CONTENT_GAMES.map((g) => (
              <option key={g} value={g}>{CONTENT[g].icon} {CONTENT[g].label}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">Koliko</span>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="field py-2.5">
            {[5, 10, 15, 25].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        {showDiff ? (
          <label className="flex flex-col gap-1.5">
            <span className="label">Težina</span>
            <select value={diff} onChange={(e) => setDiff(Number(e.target.value))} className="field py-2.5">
              <option value={0}>Mješano</option>
              {[1, 2, 3].map((d) => <option key={d} value={d}>{DIFF_LABEL[d]}</option>)}
            </select>
          </label>
        ) : (
          <span />
        )}
        <label className="flex flex-col gap-1.5">
          <span className="label">Tema (nije obavezno)</span>
          <input value={theme} onChange={(e) => setTheme(e.target.value)} maxLength={120} placeholder="npr. HNL i hrvatska reprezentacija" className="field py-2.5" />
        </label>
      </div>
      <button type="button" disabled={pending} onClick={go} className="btn-primary btn-sm w-fit">{checking ? 'Provjeravam…' : pending ? 'AI piše…' : '✦ Generiraj'}</button>
      {checking && <p role="status" className="text-[14px] text-text-soft">{checking}</p>}
      {result && (
        <div role="status" className="flex flex-col gap-1 text-[14px]">
          {result.ok && <p className="text-ok">✓ {result.ok}</p>}
          {result.error && <p className="text-red-text">{result.error}</p>}
          {!!result.dup?.length && <p className="text-muted">Preskočeno {result.dup.length} koji već postoje.</p>}
          {!!result.bad?.length && <p className="text-warn">Neispravno {result.bad.length}: {result.bad.slice(0, 4).map((b) => `#${b.i} ${b.why}`).join('; ')}{result.bad.length > 4 ? ' …' : ''}</p>}
        </div>
      )}
    </section>
  );
}
