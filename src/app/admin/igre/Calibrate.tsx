'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { calibrateStep, verifyBingoStep } from './actions';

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

/** Bingo: provjera igrača iz Wikipedije i Wikidate, u serijama dok ne bude gotovo. */
export function VerifyBingo({ left: initial, v2 }: { left: number; v2: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(initial);
  const [stats, setStats] = useState({ ok: 0, review: 0 });
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    setRunning(true);
    setMsg('');
    for (let i = 0; i < 120; i++) {
      const r = await verifyBingoStep();
      if (r.error) { setMsg(`Greška: ${r.error}`); break; }
      setLeft(r.left);
      setStats((s) => ({ ok: s.ok + r.ok, review: s.review + r.review }));
      if (!r.left || !r.done) break;
    }
    setRunning(false);
    router.refresh();
  };
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex flex-col gap-0.5">
        <span className="text-[15px] font-semibold">Podaci igrača iz izvora</span>
        <span className="text-[13px] text-muted">Klubovi, lige, reprezentacija, pozicija i trofeji čitaju se s Wikipedije i provjeravaju na Wikidati – ne iz AI pamćenja. Potvrđenih: {v2}. Za proširene kategorije (lige, Dinamo, Hajduk, Roma…) treba ih barem 80.{left ? ` Čeka provjeru: ${left}.` : ''}</span>
        {(stats.ok > 0 || stats.review > 0) && <span role="status" className="text-[13px] text-ok">Potvrđeno {stats.ok} · na pregled {stats.review}</span>}
        {msg && <span role="status" className="text-[13px] text-warn">{msg}</span>}
      </div>
      {left > 0 && <button type="button" disabled={running} onClick={go} className="btn-primary btn-sm">{running ? `Provjeravam… još ${left}` : 'Provjeri igrače'}</button>}
    </div>
  );
}
