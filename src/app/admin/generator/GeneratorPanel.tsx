'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { generateNow, getRun, stopRun, type RunView } from './actions';

/** Pokretanje generatora + uživo dnevnik. Posao radi na serveru, pa osvježavanje ili izlazak ništa ne prekida. */
export function GeneratorPanel({ initial }: { initial: RunView | null }) {
  const router = useRouter();
  const [run, setRun] = useState<RunView | null>(initial);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const running = run?.status === 'running';

  // dok radi: svake 2 s povuci nove redove dnevnika
  const runId = run?.id;
  useEffect(() => {
    if (!runId || !running) return;
    const t = setInterval(async () => {
      const r = await getRun(runId);
      if (!r) return;
      setRun(r);
      if (r.status !== 'running') router.refresh();
    }, 2000);
    return () => clearInterval(t);
  }, [runId, running, router]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [run?.log]);

  async function start() {
    setStarting(true);
    setNotice(null);
    const { id } = await generateNow();
    if (!id) setNotice('Generator već radi.');
    else setRun(await getRun(id));
    setStarting(false);
  }

  async function stop() {
    if (!run) return;
    await stopRun(run.id);
    setRun({ ...run, cancel_requested: true });
  }

  const STATUS = { running: 'Radi…', done: 'Gotovo', failed: 'Nije uspjelo', cancelled: 'Zaustavljeno' } as const;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={start} disabled={starting || running} className="btn-primary">
          {running ? (<><span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />Generator radi</>) : starting ? 'Pokrećem…' : 'Generiraj sad'}
        </button>
        {running && (
          <button type="button" onClick={stop} disabled={run?.cancel_requested} className="btn-ghost">
            {run?.cancel_requested ? 'Zaustavljam…' : 'Zaustavi'}
          </button>
        )}
        {notice && <span className="text-[14px] text-warn">{notice}</span>}
      </div>

      {run && (
        <div className="card flex flex-col gap-2 p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
            <span className="text-[14px] font-semibold">
              {STATUS[run.status]}
              {run.status !== 'running' && ` · ${run.added_active} u trening · ${run.added_draft} u nacrte`}
            </span>
            <span className="text-[12px] text-muted">
              {new Date(run.started_at).toLocaleTimeString('hr-HR', { timeZone: 'Europe/Sarajevo', hour: '2-digit', minute: '2-digit' })} · {run.trigger === 'cron' ? 'automatski' : 'ručno'}
            </span>
          </div>
          <pre ref={logRef} aria-live="polite" className="max-h-[420px] overflow-y-auto whitespace-pre-wrap break-words border-t border-line px-4 py-3 font-mono text-[12.5px] leading-relaxed text-text-soft">
            {run.log || 'Čekam prve korake…'}
          </pre>
          {running && <p className="px-4 pb-3 text-[12px] text-muted">Možeš zatvoriti ili osvježiti stranicu – generator radi na serveru i dnevnik će biti ovdje.</p>}
        </div>
      )}
    </section>
  );
}
