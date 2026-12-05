'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { FORMAT_LABELS, GEN_FORMATS, TOPICS } from '@/lib/topics';
import { generateNow, getRun, stopRun, type RunView } from './actions';

/** Pokretanje generatora + uživo dnevnik. Posao radi na serveru, pa osvježavanje ili izlazak ništa ne prekida. */
export function GeneratorPanel({ initial }: { initial: RunView | null }) {
  const router = useRouter();
  const [run, setRun] = useState<RunView | null>(initial);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [finished, setFinished] = useState<RunView | null>(null);
  const [topic, setTopic] = useState('');
  const [prompt, setPrompt] = useState('');
  const [formats, setFormats] = useState<string[]>([]);
  const [count, setCount] = useState(16);
  const custom = !!topic || !!prompt.trim() || formats.length > 0;
  const logRef = useRef<HTMLPreElement>(null);
  const running = run?.status === 'running';

  // dok radi: svake 2 s povuci nove redove dnevnika
  const runId = run?.id;
  useEffect(() => {
    if (!runId || !running) return;
    const t = setInterval(async () => {
      const r = await getRun(runId);
      if (!r) return;
      if (r.status === 'running') return setRun(r);
      // gotovo: dnevnik se sklanja, pokretanje postaje novi red u tablici
      setRun(null);
      setFinished(r);
      router.refresh();
    }, 2000);
    return () => clearInterval(t);
  }, [runId, running, router]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [run?.log]);

  async function start() {
    setStarting(true);
    setNotice(null);
    setFinished(null);
    const { id } = await generateNow(topic, custom ? { prompt, formats, count: Math.max(1, count) } : {});
    if (!id) setNotice('Generator već radi.');
    else setRun(await getRun(id));
    setStarting(false);
  }

  async function stop() {
    if (!run) return;
    await stopRun(run.id);
    setRun({ ...run, cancel_requested: true });
  }

  // aktivni korak iz dnevnika: "[3/8] Tema – pišem…", ili završna provjera
  const lines = run?.log?.split('\n') ?? [];
  const topicLine = [...lines].reverse().find((l) => /\[\d+\/\d+\]/.test(l));
  const checking = lines.some((l) => l.includes('AI provjera kvalitete'));
  const step = running ? (checking ? 'Provjera kvalitete i spremanje…' : topicLine ? topicLine.replace(/^\S+\s+/, '') : 'Učim iz prijava i pripremam plan…') : null;

  return (
    <section className="flex flex-col gap-3">
      <div className="card flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[15px] font-semibold">{running ? 'Generator radi' : 'Ručno pokretanje'}</span>
          <span className="text-[13px] text-muted">
            {running
              ? step
              : custom
                ? `Ručni krug: ${count} pitanja${topic ? ` · ${topic}` : ''}${formats.length ? ` · ${formats.map((f) => FORMAT_LABELS[f] ?? f).join(', ')}` : ''}${prompt.trim() ? ' · po tvojoj uputi' : ''}.`
                : 'Bez odabira: cijeli tjedni krug (oko 50 pitanja kroz sve teme, 10–20 min). Automatski svakog ponedjeljka u 5:00.'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {running && (
            <button type="button" onClick={stop} disabled={run?.cancel_requested} className="btn-ghost btn-sm">
              {run?.cancel_requested ? 'Zaustavljam…' : 'Zaustavi'}
            </button>
          )}
          <button type="button" onClick={start} disabled={starting || running} className="btn-primary btn-sm">
            {running ? (<><span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />Radi…</>) : starting ? 'Pokrećem…' : '✦ Generiraj sad'}
          </button>
        </div>
      </div>
      {!running && (
        <div className="card flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-text-soft">Uputa za AI (neobavezno)</span>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Npr. „Pitanja o igračima iz BiH koji su igrali u Turskoj” ili „Hajduk 90-ih, Liga prvaka 1994./95.” – vodi izbor priča i pretragu weba."
              className="field bg-bg text-[15px]"
            />
          </label>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-text-soft">Vrste pitanja {formats.length ? '' : <span className="font-normal text-muted">(sve)</span>}</span>
            <div className="flex flex-wrap gap-1.5">
              {GEN_FORMATS.map((f) => {
                const on = formats.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFormats((cur) => (on ? cur.filter((x) => x !== f) : [...cur, f]))}
                    className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${on ? 'border-red-text bg-red/20 text-text' : 'border-line-strong text-text-soft hover:text-text'}`}
                  >
                    {FORMAT_LABELS[f] ?? f}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-text-soft">Tema</span>
              <select value={topic} onChange={(e) => setTopic(e.target.value)} className="min-h-10 rounded-[10px] border border-line-strong bg-bg px-3 text-[14px]">
                <option value="">{custom ? 'Bilo koja (AI bira)' : 'Sve teme (tjedni krug)'}</option>
                {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            {custom && (
              <label className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-text-soft">Koliko pitanja</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={60}
                  value={count || ''}
                  onChange={(e) => setCount(Math.min(60, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
                  onBlur={() => setCount((c) => Math.max(1, c))}
                  className="min-h-10 w-24 rounded-[10px] border border-line-strong bg-bg px-3 text-[14px] tabular-nums"
                />
              </label>
            )}
            {custom && (
              <button type="button" onClick={() => { setPrompt(''); setFormats([]); setTopic(''); }} className="btn-ghost btn-sm">Očisti</button>
            )}
          </div>
        </div>
      )}
      {notice && <p className="text-[14px] text-warn">{notice}</p>}

      {finished && (
        <p role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line px-4 py-3 text-[15px]">
          <span>
            {finished.status === 'done' ? `✓ Gotovo: ${finished.added_active} u trening, ${finished.added_draft} u nacrte.` : finished.status === 'cancelled' ? 'Zaustavljeno.' : 'Nije uspjelo – pogledaj dnevnik u tablici.'}
          </span>
          {finished.added_active + finished.added_draft > 0 && <Link href={`/admin/generator/${finished.id}`} className="text-[14px] font-semibold">Pogledaj pitanja →</Link>}
        </p>
      )}

      {run && running && (
        <div className="overflow-hidden rounded-[16px] border border-line bg-black/30">
          <div className="flex items-center justify-between border-b border-line px-4 py-2 text-[12px] text-muted">
            <span className="flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-ok" />Dnevnik uživo</span>
            <span>{new Date(run.started_at).toLocaleTimeString('hr-HR', { timeZone: 'Europe/Sarajevo', hour: '2-digit', minute: '2-digit' })} · {run.trigger === 'cron' ? 'automatski' : 'ručno'}</span>
          </div>
          <pre ref={logRef} aria-live="polite" className="max-h-[380px] overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 font-mono text-[12.5px] leading-relaxed text-text-soft">
            {run.log || 'Čekam prve korake…'}
          </pre>
          <p className="border-t border-line px-4 py-2 text-[12px] text-muted">Možeš zatvoriti ili osvježiti stranicu – generator radi na serveru.</p>
        </div>
      )}
    </section>
  );
}
