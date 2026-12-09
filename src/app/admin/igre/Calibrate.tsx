'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { calibrateStep } from './actions';

/** AI procjena težine za sadržaj koji je još nema; ide u serijama dok se sve ne obradi. */
export function Calibrate({ pending }: { pending: { questions: number; items: number } }) {
  const router = useRouter();
  const [left, setLeft] = useState(pending);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('');
  const total = left.questions + left.items;

  const go = async () => {
    setRunning(true);
    setMsg('');
    let n = 0;
    for (let i = 0; i < 80; i++) {
      const r = await calibrateStep();
      setLeft(r.left);
      if (r.error) { setMsg(`Greška: ${r.error}`); break; }
      n += r.done;
      if (!r.done) break;
    }
    setRunning(false);
    setMsg((m) => m || `Procijenjeno ${n}.`);
    router.refresh();
  };

  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold">Težina sadržaja</span>
        <span className="text-[13px] text-muted">
          {total ? `Bez procjene: ${left.questions} pitanja, ${left.items} zapisa igara. AI procijeni koliko bi iskusnih kvizaša to znalo; poslije težinu sami ispravljaju odgovori igrača.` : 'Sve ima procjenu. Težine se dalje same ispravljaju iz odgovora igrača.'}
        </span>
        {msg && <span role="status" className="text-[13px] text-ok">{msg}</span>}
      </div>
      {total > 0 && <button type="button" disabled={running} onClick={go} className="btn-primary btn-sm">{running ? `Procjenjujem… još ${total}` : '✦ Procijeni (AI)'}</button>}
    </div>
  );
}
