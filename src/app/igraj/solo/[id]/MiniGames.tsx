'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { bingoGet, bingoPlay, chainGet, chainPlay, holGet, holTry, oddGet, oddTry, orderGet, orderSend, startSoloGame, vezeGet, vezeSend } from '../actions';

/* ───────────── zajedničko ───────────── */

const Spinner = () => (
  <div className="flex min-h-dvh items-center justify-center"><span aria-label="Učitavam" className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-red-text" /></div>
);

function useClock(ms: number | null, onEnd: () => void, key: unknown = 0) {
  const [left, setLeft] = useState(ms ?? 0);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (ms == null) return;
    const deadline = Date.now() + ms;
    let fired = false;
    setLeft(ms);
    const t = setInterval(() => {
      const l = Math.max(0, deadline - Date.now());
      setLeft(l);
      if (l <= 0 && !fired) {
        fired = true;
        clearInterval(t);
        end.current();
      }
    }, 100);
    return () => clearInterval(t);
  }, [ms, key]);
  return left;
}

function Shell({ back, eyebrow, right, timer, children }: { back: string; eyebrow: string; right?: React.ReactNode; timer?: { left: number; limit: number }; children: React.ReactNode }) {
  const pct = timer ? Math.max(0, Math.min(100, (timer.left / timer.limit) * 100)) : 0;
  const urgent = timer && timer.left < 5000;
  return (
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-4">
      <div className="flex items-center justify-between gap-3">
        <Link href={back} aria-label="Izađi" className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface">✕</Link>
        <span className="text-[13px] font-semibold text-muted">{eyebrow}</span>
        <span className="min-w-10 text-right">{right}</span>
      </div>
      {timer && (
        <div className="mt-3 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div className={`h-full rounded-full transition-[width] duration-100 ease-linear ${urgent ? 'bg-red' : 'bg-text-soft'}`} style={{ width: `${pct}%` }} />
          </div>
          <span className={`w-8 text-right text-[14px] font-bold tabular-nums ${urgent ? 'text-red-text' : 'text-muted'}`}>{Math.ceil(timer.left / 1000)}</span>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-5 py-6">{children}</div>
    </div>
  );
}

function Intro({ back, eyebrow, title, rules, onStart }: { back: string; eyebrow: string; title: string; rules: string[]; onStart: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-6 pb-8 pt-6">
      <Link href={back} className="w-fit text-[14px] text-muted hover:text-text">← Natrag</Link>
      <div className="flex flex-1 flex-col justify-center gap-8 py-10">
        <div className="flex flex-col gap-3">
          <span className="eyebrow">{eyebrow}</span>
          <h1 className="h-display text-[34px] leading-[1.05]">{title}</h1>
          <ul className="flex flex-col gap-1.5 text-[16px] text-text-soft">{rules.map((r) => <li key={r}>· {r}</li>)}</ul>
        </div>
        <button type="button" onClick={onStart} autoFocus className="btn-primary w-full text-[18px]">Kreni</button>
      </div>
    </div>
  );
}

function Done({ back, eyebrow, score, unit, record, duel, game, children }: { back: string; eyebrow: string; score: number; unit: string; record?: boolean; duel: boolean; game: string; children?: React.ReactNode }) {
  return (
    <Shell back={back} eyebrow={eyebrow}>
      <div className="flex flex-col items-center gap-2 pt-4 text-center">
        <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Kraj igre</span>
        <span className="h-display animate-pop text-[64px] leading-none tabular-nums">{score}</span>
        <span className="text-[15px] text-muted">{unit}</span>
        {record && <span className="animate-pop rounded-full bg-[#f2c14e]/15 px-3 py-1 text-[13px] font-bold text-[#f2c14e]">🏆 Novi osobni rekord!</span>}
      </div>
      {children}
      <div className="mt-auto flex flex-col gap-2.5 pt-4">
        <Link href={back} className="btn-primary w-full">{duel ? 'Rezultat dvoboja' : 'Natrag na igre'}</Link>
        {!duel && game !== 'veze' && (
          <form action={startSoloGame.bind(null, game as never)}><button className="btn-ghost w-full">↻ Igraj ponovno</button></form>
        )}
      </div>
    </Shell>
  );
}

/* ───────────── Viša ili niža ───────────── */

type HolV = NonNullable<Awaited<ReturnType<typeof holGet>>>;

export function HigherLower({ runId, back, fresh }: { runId: number; back: string; fresh: boolean }) {
  const [started, setStarted] = useState(!fresh);
  const [v, setV] = useState<HolV | null>(null);
  const [reveal, setReveal] = useState<{ bv: number; ok: boolean; guess: string } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [record, setRecord] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => setV(await holGet(runId)), [runId]);
  useEffect(() => { if (started) load(); }, [started, load]);

  const guess = async (g: 'vise' | 'manje' | 'isteklo') => {
    if (!v || v.done || busy.current) return;
    busy.current = true;
    setChosen(g);
    const r = await holTry(runId, v.index, g);
    if (r && 'ok' in r) {
      setReveal({ bv: r.bv, ok: r.ok, guess: g });
      if (r.record) setRecord(true);
      await new Promise((res) => setTimeout(res, r.ok ? 1100 : 1900));
    }
    await load();
    setReveal(null);
    setChosen(null);
    busy.current = false;
  };
  const left = useClock(v && !v.done && !reveal && !chosen ? v.remainingMs : null, () => guess('isteklo'));

  if (!started) return <Intro back={back} eyebrow="⬆️ Viša ili niža" title="Više ili manje?" rules={['Vidiš broj za prvi pojam – je li drugi veći ili manji?', 'Ista kategorija cijelu igru, 15 sekundi po odluci.', 'Jednako se računa kao pogodak. Prva greška – kraj.']} onStart={() => setStarted(true)} />;
  if (!v) return <Spinner />;
  if (v.done) {
    return (
      <Done back={back} eyebrow="⬆️ Viša ili niža" score={v.score} unit={`zaredom · ${v.meta?.title ?? ''}`} record={record} duel={!!v.duelId} game="visanize">
        {v.history.length > 0 && (
          <ul className="card flex flex-col divide-y divide-line p-0">
            {v.history.slice(-6).map((h, i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
                <span aria-hidden>{h.ok ? '✅' : h.late ? '⏱' : '❌'}</span>
                <span className="min-w-0 flex-1 truncate">{h.b}</span>
                <span className="font-bold tabular-nums">{h.bv}</span>
                <span className="text-muted">{h.late && !h.ok ? 'isteklo' : `vs ${h.av}`}</span>
              </li>
            ))}
          </ul>
        )}
      </Done>
    );
  }
  const Card = ({ label, value, hidden, tone }: { label: string; value: number | null; hidden?: boolean; tone?: string }) => (
    <div className={`flex flex-1 flex-col items-center justify-center gap-2 rounded-[22px] border p-5 text-center transition-colors ${tone ?? 'border-line bg-surface'}`}>
      <span className="h-display text-[22px] leading-tight">{label}</span>
      <span className={`h-display text-[44px] leading-none tabular-nums ${hidden ? 'text-muted' : ''}`}>{hidden ? '?' : value}</span>
      <span className="text-[12px] text-muted">{v.meta?.unit}</span>
    </div>
  );
  return (
    <Shell back={back} eyebrow={`⬆️ ${v.meta?.title}`} right={<span className="h-display text-[20px] tabular-nums">{v.score}</span>} timer={reveal ? undefined : { left, limit: v.limitMs }}>
      <Card label={v.a.label} value={v.a.value} />
      <Card label={v.b.label} value={reveal?.bv ?? null} hidden={!reveal} tone={reveal ? (reveal.ok ? 'border-ok/50 bg-ok/10' : 'border-red/50 bg-red/10') : undefined} />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" disabled={!!reveal || !!chosen} onClick={() => guess('manje')} className={`btn-ghost min-h-[60px] text-[17px] ${chosen === 'manje' ? 'ring-2 ring-text' : ''}`}>⬇️ {v.meta?.less}</button>
        <button type="button" disabled={!!reveal || !!chosen} onClick={() => guess('vise')} className={`btn-primary min-h-[60px] text-[17px] ${chosen === 'vise' ? 'ring-2 ring-text' : ''}`}>⬆️ {v.meta?.more}</button>
      </div>
    </Shell>
  );
}

/* ───────────── Redoslijed ───────────── */

type OrdV = NonNullable<Awaited<ReturnType<typeof orderGet>>>;
type OrdR = NonNullable<Awaited<ReturnType<typeof orderSend>>>;

export function OrderGame({ runId, back, fresh }: { runId: number; back: string; fresh: boolean }) {
  const [started, setStarted] = useState(!fresh);
  const [v, setV] = useState<OrdV | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [res, setRes] = useState<OrdR | null>(null);
  const [record, setRecord] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => { setPicked([]); setRes(null); setV(await orderGet(runId)); }, [runId]);
  useEffect(() => { if (started) load(); }, [started, load]);

  const submit = async (order: number[]) => {
    if (!v || v.done || busy.current) return;
    busy.current = true;
    const full = [...order, ...v.items.map((x) => x.id).filter((id) => !order.includes(id))];
    const r = await orderSend(runId, v.round, full);
    if (r) { setRes(r); if (r.record) setRecord(true); }
    busy.current = false;
  };
  const left = useClock(v && !v.done && !res ? v.remainingMs : null, () => submit(picked));

  if (!started) return <Intro back={back} eyebrow="📅 Redoslijed" title="Složi po vremenu." rules={['5 rundi, u svakoj 4 događaja.', 'Dodiruj ih od najstarijeg prema najnovijem.', 'Bod za svaki na pravom mjestu – 45 sekundi po rundi.']} onStart={() => setStarted(true)} />;
  if (!v) return <Spinner />;
  if (v.done && !res) {
    return (
      <Done back={back} eyebrow="📅 Redoslijed" score={v.score} unit={`od ${v.max}`} record={record} duel={!!v.duelId} game="redoslijed">
        <ul className="flex flex-col gap-2">
          {v.history.map((h, i) => (
            <li key={i} className="card flex items-center justify-between p-3 text-[14px]"><span className="text-muted">Runda {i + 1}</span><span className="font-bold tabular-nums">{h.points}/4</span></li>
          ))}
        </ul>
      </Done>
    );
  }
  if (res) {
    return (
      <Shell back={back} eyebrow={`📅 Runda ${(v.done ? (v as { history: unknown[] }).history.length : (v as { round: number }).round + 1)}`} right={<span className="h-display text-[20px] tabular-nums">{res.score}</span>}>
        <p className="h-display text-center text-[26px]">{res.late ? 'Isteklo vrijeme' : `${res.points}/4 na pravom mjestu`}</p>
        <ol className="flex flex-col gap-2">
          {res.solution.map((s, i) => {
            const ok = res.mine[i] === s.id;
            return (
              <li key={s.id} className={`flex items-center gap-3 rounded-[16px] border p-3.5 ${ok ? 'border-ok/40 bg-ok/10' : 'border-line bg-surface'}`}>
                <span className="h-display w-12 shrink-0 text-[18px] tabular-nums">{s.year}</span>
                <span className="min-w-0 flex-1 text-[15px] leading-snug">{s.label}</span>
                <span aria-label={ok ? 'točno' : 'krivo'}>{ok ? '✓' : '✗'}</span>
              </li>
            );
          })}
        </ol>
        <button type="button" onClick={load} autoFocus className="btn-primary mt-auto w-full">{res.finished ? 'Rezultat' : 'Sljedeća runda'}</button>
      </Shell>
    );
  }
  if (v.done) return <Spinner />;
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <Shell back={back} eyebrow={`📅 Runda ${v.round + 1}/${v.rounds}`} right={<span className="h-display text-[20px] tabular-nums">{v.score}</span>} timer={{ left, limit: v.limitMs }}>
      <p className="text-center text-[15px] text-text-soft">Dodiruj od <strong className="text-text">najstarijeg</strong> prema najnovijem</p>
      <ul className="flex flex-col gap-2.5">
        {v.items.map((it) => {
          const n = picked.indexOf(it.id);
          return (
            <li key={it.id}>
              <button type="button" onClick={() => toggle(it.id)} className={`flex min-h-[64px] w-full items-center gap-3 rounded-[18px] border p-3.5 text-left transition-colors active:scale-[0.99] ${n >= 0 ? 'border-red-text bg-red/10' : 'border-line bg-surface hover:bg-surface-2'}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[16px] font-bold ${n >= 0 ? 'bg-red text-white' : 'bg-surface-2 text-muted'}`}>{n >= 0 ? n + 1 : ''}</span>
                <span className="text-[16px] leading-snug">{it.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex gap-2.5">
        <button type="button" onClick={() => setPicked([])} disabled={!picked.length} className="btn-ghost flex-1">Poništi</button>
        <button type="button" onClick={() => submit(picked)} disabled={picked.length < v.items.length} className="btn-primary flex-[2]">Potvrdi</button>
      </div>
    </Shell>
  );
}

/* ───────────── Uljez ───────────── */

type OddV = NonNullable<Awaited<ReturnType<typeof oddGet>>>;
type OddR = NonNullable<Awaited<ReturnType<typeof oddTry>>>;

export function OddOneOut({ runId, back, fresh }: { runId: number; back: string; fresh: boolean }) {
  const [started, setStarted] = useState(!fresh);
  const [v, setV] = useState<OddV | null>(null);
  const [res, setRes] = useState<(OddR & { pick: number }) | null>(null);
  const [record, setRecord] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => { setRes(null); setV(await oddGet(runId)); }, [runId]);
  useEffect(() => { if (started) load(); }, [started, load]);

  const pick = async (i: number) => {
    if (!v || v.done || busy.current || res) return;
    busy.current = true;
    const r = await oddTry(runId, v.index, i);
    if (r) { setRes({ ...r, pick: i }); if (r.record) setRecord(true); }
    busy.current = false;
  };
  const left = useClock(v && !v.done && !res ? v.remainingMs : null, () => pick(-1));

  if (!started) return <Intro back={back} eyebrow="🕵️ Uljez" title="Koji ne pripada?" rules={['10 rundi, u svakoj 4 pojma.', 'Tri imaju nešto zajedničko – nađi uljeza.', '15 sekundi po rundi, nakon svake vidiš zašto.']} onStart={() => setStarted(true)} />;
  if (!v) return <Spinner />;
  if (v.done) return <Done back={back} eyebrow="🕵️ Uljez" score={v.score} unit={`od ${v.total}`} record={record} duel={!!v.duelId} game="uljez" />;
  return (
    <Shell back={back} eyebrow={`🕵️ ${v.index + 1}/${v.total}`} right={<span className="h-display text-[20px] tabular-nums">{res?.score ?? v.score}</span>} timer={res ? undefined : { left, limit: v.limitMs }}>
      <p className="h-display text-center text-[24px]">{res ? (res.ok ? 'Točno!' : res.pick < 0 ? 'Isteklo vrijeme' : 'Nije taj') : 'Tko je uljez?'}</p>
      <div className="grid grid-cols-2 gap-3">
        {v.options.map((o, i) => {
          const tone = res ? (i === res.odd ? 'border-ok bg-ok/15' : i === res.pick ? 'border-red bg-red/10' : 'border-line bg-surface opacity-60') : 'border-line bg-surface hover:bg-surface-2';
          return (
            <button key={i} type="button" disabled={!!res} onClick={() => pick(i)} className={`flex min-h-[96px] items-center justify-center rounded-[20px] border p-3 text-center text-[16px] font-semibold leading-snug transition-colors active:scale-[0.98] ${tone}`}>{o}</button>
          );
        })}
      </div>
      {res && <p className="card text-[15px] leading-relaxed text-text-soft">💡 {res.why}</p>}
      {res && <button type="button" onClick={load} autoFocus className="btn-primary mt-auto w-full">{res.finished ? 'Rezultat' : 'Dalje'}</button>}
    </Shell>
  );
}

/* ───────────── Veze ───────────── */

type VezeV = NonNullable<Awaited<ReturnType<typeof vezeGet>>> & { hit?: boolean; oneAway?: boolean; already?: boolean; record?: boolean };
const GROUP_TONES = ['bg-[#f2c14e]/25 border-[#f2c14e]/50', 'bg-ok/20 border-ok/40', 'bg-[#6aa9ff]/20 border-[#6aa9ff]/40', 'bg-[#b48cff]/20 border-[#b48cff]/40'];

export function Connections({ runId, back, fresh, daily }: { runId: number; back: string; fresh: boolean; daily: boolean }) {
  const [started, setStarted] = useState(!fresh);
  const [v, setV] = useState<VezeV | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!started) return;
    vezeGet(runId).then((x) => { setV(x as VezeV); setOrder((x?.items ?? []) as string[]); });
  }, [started, runId]);

  if (!started) return <Intro back={back} eyebrow={daily ? '🧩 Veze · slagalica dana' : '🧩 Veze'} title="16 pojmova, 4 veze." rules={['Odaberi 4 pojma koja imaju nešto zajedničko.', 'Najviše 4 greške – „Jedan fali” znači da si blizu.', daily ? 'Ista slagalica za sve danas, jedan pokušaj.' : 'Kod jednakih bodova pobjeđuje brži.']} onStart={() => setStarted(true)} />;
  if (!v) return <Spinner />;

  const send = async () => {
    if (sel.length !== 4 || busy) return;
    setBusy(true);
    const r = (await vezeSend(runId, sel)) as VezeV | null;
    setBusy(false);
    if (!r) return;
    setV(r);
    if (r.already) setMsg('To si već probao.');
    else if (r.hit) { setMsg(''); setSel([]); }
    else { setMsg(r.oneAway ? 'Jedan fali!' : 'Nije veza.'); setShake(true); setTimeout(() => setShake(false), 450); }
    setOrder((o) => o.filter((x) => (r.items as string[]).includes(x)));
    if (r.done) setSel([]);
  };

  const groups = (
    <div className="flex flex-col gap-2">
      {[...v.solved.map((g) => ({ g, ok: true })), ...v.unsolved.map((g) => ({ g, ok: false }))].map(({ g, ok }, i) => (
        <div key={g.name} className={`animate-pop rounded-[16px] border p-3 text-center ${ok ? GROUP_TONES[i % 4] : 'border-line bg-surface-2'}`}>
          <p className="text-[14px] font-bold uppercase tracking-[0.04em]">{g.name}</p>
          <p className="text-[14px] text-text-soft">{g.items.join(', ')}</p>
        </div>
      ))}
    </div>
  );

  if (v.done) {
    return (
      <Done back={back} eyebrow="🧩 Veze" score={v.score} unit={`bodova · ${v.solved.length}/4 veze${v.ms ? ` · ${Math.round(v.ms / 1000)} s` : ''}`} record={v.record} duel={!!v.duelId} game="veze">
        {groups}
        {daily && <p className="text-center text-[13px] text-muted">Nova slagalica sutra.</p>}
      </Done>
    );
  }

  return (
    <Shell back={back} eyebrow="🧩 Veze" right={<span className="flex justify-end gap-1" aria-label={`${v.maxMistakes - v.mistakes} pokušaja preostalo`}>{Array.from({ length: v.maxMistakes }, (_, i) => <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < v.maxMistakes - v.mistakes ? 'bg-text-soft' : 'bg-surface-2'}`} />)}</span>}>
      {groups}
      <div className={`grid grid-cols-4 gap-2 ${shake ? 'animate-shake' : ''}`}>
        {order.map((it) => {
          const on = sel.includes(it);
          return (
            <button key={it} type="button" onClick={() => setSel((s) => (on ? s.filter((x) => x !== it) : s.length < 4 ? [...s, it] : s))} className={`flex min-h-[68px] items-center justify-center rounded-[14px] p-1.5 text-center text-[13px] font-semibold leading-tight transition-colors active:scale-[0.97] sm:text-[14px] ${on ? 'bg-text text-bg' : 'bg-surface-2 hover:bg-line'}`}>
              <span className="break-words [hyphens:auto]" lang="hr">{it}</span>
            </button>
          );
        })}
      </div>
      <p role="status" className="min-h-6 text-center text-[15px] font-semibold text-warn">{msg}</p>
      <div className="mt-auto grid grid-cols-3 gap-2">
        <button type="button" onClick={() => setOrder((o) => [...o].sort(() => Math.random() - 0.5))} className="btn-ghost text-[14px]">Izmiješaj</button>
        <button type="button" onClick={() => setSel([])} disabled={!sel.length} className="btn-ghost text-[14px]">Poništi</button>
        <button type="button" onClick={send} disabled={sel.length !== 4 || busy} className="btn-primary text-[14px]">{busy ? '…' : 'Provjeri'}</button>
      </div>
    </Shell>
  );
}

/* ───────────── Bingo ───────────── */

type BingoV = NonNullable<Awaited<ReturnType<typeof bingoGet>>> & { record?: boolean };
const GROUP_DOT: Record<string, string> = { club: 'bg-red', nat: 'bg-[#6aa9ff]', trophy: 'bg-[#f2c14e]', pos: 'bg-ok' };

export function Bingo({ runId, back, fresh }: { runId: number; back: string; fresh: boolean }) {
  const [started, setStarted] = useState(!fresh);
  const [v, setV] = useState<BingoV | null>(null);
  const [flash, setFlash] = useState<{ cell: number; ok: boolean } | null>(null);
  const [record, setRecord] = useState(false);
  const busy = useRef(false);

  useEffect(() => { if (started) bingoGet(runId).then((x) => setV(x as BingoV)); }, [started, runId]);

  const move = async (cell: number) => {
    if (!v || v.done || busy.current) return;
    busy.current = true;
    const r = (await bingoPlay(runId, v.pos, cell)) as BingoV | null;
    if (r) {
      if (cell >= 0) { setFlash({ cell, ok: !!r.last?.ok }); setTimeout(() => setFlash(null), 700); }
      if (r.record) setRecord(true);
      setV(r);
    }
    busy.current = false;
  };
  const left = useClock(v && !v.done ? v.remainingMs : null, () => move(-1), v?.pos);

  if (!started) return <Intro back={back} eyebrow="🎱 Bingo" title="Popuni ploču." rules={['16 polja: klubovi, reprezentacije, trofeji, pozicije.', 'Igrači dolaze jedan po jedan – dodirni polje kojem pripada.', 'Krivo polje, preskok ili isteklo vrijeme troše kartu. Imaš 22 karte i jedan džoker.']} onStart={() => setStarted(true)} />;
  if (!v) return <Spinner />;

  const filled = v.board.filter((c) => c.name).length;
  const grid = (
    <div className="mx-auto grid w-full max-w-[420px] grid-cols-4 gap-1.5">
      {v.board.map((c, i) => {
        const f = flash?.cell === i;
        const tone = c.name ? 'border-ok/50 bg-ok/15' : f && !flash?.ok ? 'border-red bg-red/15 animate-shake' : 'border-line bg-surface hover:bg-surface-2';
        return (
          <button key={i} type="button" disabled={!!c.name || v.done} onClick={() => move(i)} className={`relative flex aspect-square flex-col items-center justify-center gap-1 rounded-[12px] border p-1 text-center transition-colors active:scale-[0.97] ${tone}`}>
            <span aria-hidden className={`absolute left-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${GROUP_DOT[c.group]}`} />
            <span className={`text-[11px] font-semibold leading-tight sm:text-[13px] ${c.name ? 'text-muted' : ''}`}>{c.label}</span>
            {c.name && <span className="line-clamp-2 text-[11px] font-bold leading-tight text-ok sm:text-[12px]">{c.name}</span>}
          </button>
        );
      })}
    </div>
  );

  if (v.done) {
    return (
      <Done back={back} eyebrow="🎱 Bingo" score={v.score} unit={filled === 16 ? `bodova · BINGO! (16 polja + ${v.score - 16} preostalih karata)` : `od 16 polja`} record={record || v.record} duel={!!v.duelId} game="bingo">
        {grid}
      </Done>
    );
  }

  const last = v.last;
  return (
    <Shell back={back} eyebrow={`🎱 ${filled}/16 polja`} right={<span className="text-[13px] font-semibold tabular-nums text-muted">{v.deck - v.pos} karata</span>} timer={{ left, limit: v.limitMs }}>
      <div className="flex flex-col items-center gap-1 rounded-[20px] border border-line bg-surface p-4 text-center">
        <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Karta {v.pos + 1}/{v.deck}</span>
        <span key={v.pos} className="h-display animate-pop text-[28px] leading-tight">{v.player}</span>
      </div>
      <p role="status" className="min-h-5 text-center text-[13px] text-muted">
        {last ? (last.ok ? <span className="text-ok">✓ {last.name} – dobro!</span> : <>✗ {last.name}{last.fits.length ? ` · pašao je u: ${last.fits.join(', ')}` : ' · nije pašao nigdje otvoreno'}</>) : 'Dodirni polje kojem igrač pripada'}
      </p>
      {grid}
      <div className="mt-auto grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => move(-1)} className="btn-ghost">Preskoči</button>
        <button type="button" onClick={() => move(-2)} disabled={v.wild} className="btn-ghost border-[#f2c14e]/50">{v.wild ? 'Džoker iskorišten' : '🃏 Džoker'}</button>
      </div>
    </Shell>
  );
}

/* ───────────── Lanac ───────────── */

type ChainV = NonNullable<Awaited<ReturnType<typeof chainGet>>>;
type ChainLast = { points: number; path: string[]; best: string[] };
const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

export function ChainGame({ runId, back, fresh }: { runId: number; back: string; fresh: boolean }) {
  const [started, setStarted] = useState(!fresh);
  const [v, setV] = useState<ChainV | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [between, setBetween] = useState<ChainLast | null>(null);
  const [record, setRecord] = useState(false);
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { if (started) chainGet(runId).then(setV); }, [started, runId]);

  const send = async (name: string) => {
    if (!v || v.done || busy.current) return;
    busy.current = true;
    input.current?.focus();
    const r = await chainPlay(runId, v.round, name);
    busy.current = false;
    setTyped('');
    setError(r.error ?? '');
    if (r.record) setRecord(true);
    const nv = r.view;
    if (!nv) return;
    // runda je gotova → pokaži rezultat runde
    if (!nv.done && nv.round !== v.round) setBetween(nv.results[nv.results.length - 1] as ChainLast);
    else if (nv.done && 'results' in nv && nv.results.length) setBetween(null);
    setV(nv);
  };
  const left = useClock(v && !v.done && !between ? v.remainingMs : null, () => send(''), v && !v.done ? v.round : -1);

  if (!started) return <Intro back={back} eyebrow="🔗 Lanac" title="Poveži dva igrača." rules={['Upiši igrača koji je igrao u istom klubu kao zadnji u lancu.', 'Čim netko dijeli klub s ciljem – lanac je gotov.', '3 runde po 60 sekundi, do 5 bodova po rundi (manje za duži lanac).']} onStart={() => setStarted(true)} />;
  if (!v) return <Spinner />;

  const Path = ({ r }: { r: ChainLast }) => (
    <div className="flex flex-col gap-1.5 text-[14px]">
      <p className="flex flex-wrap items-center gap-1">{r.path.map((n, i) => <span key={i} className="flex items-center gap-1">{i > 0 && <span className="text-muted">→</span>}<span className="font-semibold">{n}</span></span>)}</p>
      {r.best.length > 0 && r.best.length < r.path.length && <p className="text-[13px] text-muted">Najkraće: {r.best.join(' → ')}</p>}
    </div>
  );

  if (v.done) {
    return (
      <Done back={back} eyebrow="🔗 Lanac" score={v.score} unit={`od ${v.rounds * 5}`} record={record} duel={!!v.duelId} game="lanac">
        <ul className="flex flex-col gap-2">
          {v.results.map((r, i) => (
            <li key={i} className="card flex flex-col gap-2 p-3.5">
              <span className="flex justify-between text-[13px] text-muted"><span>Runda {i + 1}</span><span className={`font-bold tabular-nums ${r.points ? 'text-ok' : ''}`}>{r.points ? `+${r.points}` : '0'}</span></span>
              <Path r={r as ChainLast} />
            </li>
          ))}
        </ul>
      </Done>
    );
  }

  if (between) {
    return (
      <Shell back={back} eyebrow={`🔗 Runda ${v.round}/${v.rounds}`} right={<span className="h-display text-[20px] tabular-nums">{v.score}</span>}>
        <p className="h-display text-center text-[26px]">{between.points ? `Lanac spojen! +${between.points}` : 'Lanac nije spojen'}</p>
        <div className="card"><Path r={between} /></div>
        <button type="button" onClick={async () => { setV(await chainGet(runId)); setBetween(null); }} autoFocus className="btn-primary mt-auto w-full">Sljedeća runda</button>
      </Shell>
    );
  }

  const q = fold(typed.trim());
  const used = new Set(v.chain.map((c) => c.name));
  const sugg = q.length >= 2 ? v.names.filter((n) => !used.has(n) && fold(n).includes(q)).slice(0, 6) : [];
  return (
    <Shell back={back} eyebrow={`🔗 Runda ${v.round + 1}/${v.rounds}`} right={<span className="h-display text-[20px] tabular-nums">{v.score}</span>} timer={{ left, limit: v.limitMs }}>
      <ol className="flex flex-col gap-1.5">
        {v.chain.map((c, i) => (
          <li key={i} className="flex flex-col items-center gap-1">
            {i > 0 && <span className="text-[12px] text-muted">↓ {c.via.join(', ')}</span>}
            <span className={`rounded-full px-4 py-1.5 text-[15px] font-semibold ${i === 0 ? 'bg-red/15 text-red-text' : 'bg-surface'}`}>{c.name}</span>
          </li>
        ))}
        <li className="flex flex-col items-center gap-1">
          <span className="text-[12px] text-muted">⋮ {v.optimal === 1 ? 'najmanje 1 igrač između' : `najmanje ${v.optimal} igrača između`}</span>
          <span className="rounded-full border border-dashed border-ok/60 px-4 py-1.5 text-[15px] font-semibold text-ok">🎯 {v.target.name}</span>
        </li>
      </ol>
      <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) send(sugg.length === 1 ? sugg[0] : typed); }} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <input ref={input} value={typed} onChange={(e) => { setTyped(e.target.value); setError(''); }} placeholder={`Suigrač iz kluba – ${v.chain[v.chain.length - 1].name}`} className="field min-h-[52px] flex-1 bg-surface text-[16px]" aria-label="Igrač" autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="send" autoFocus />
          <button className="btn-primary w-14 px-0 text-[20px]" aria-label="Dodaj" onPointerDown={(e) => e.preventDefault()}>→</button>
        </div>
        {sugg.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {sugg.map((n) => <button key={n} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => send(n)} className="rounded-full bg-surface-2 px-3 py-1.5 text-[14px] font-semibold hover:bg-line">{n}</button>)}
          </div>
        )}
        {error && <p role="alert" className="text-[14px] text-warn">{error}</p>}
      </form>
      <button type="button" onClick={() => send('')} className="mt-auto min-h-10 text-[14px] text-muted underline hover:text-text">Odustani od runde</button>
    </Shell>
  );
}
