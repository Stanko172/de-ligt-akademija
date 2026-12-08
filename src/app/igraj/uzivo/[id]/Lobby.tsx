'use client';

import type { RealtimeChannel } from '@supabase/supabase-js';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/ui';
import { liveToAsync, startLive } from '@/app/(app)/igre/actions';
import { createClient } from '@/lib/supabase/client';

type P = { id: string; name: string };

/** Svlačionica: oba igrača se nađu, zajednički odbrojavanje, pa igra u isto vrijeme. */
export function Lobby({ duelId, kind, channel, me, opp, host, startAt, playHref }: {
  duelId: number; kind: string; channel: string; me: P; opp: P; host: boolean; startAt: string | null; playHref: string;
}) {
  const router = useRouter();
  const [here, setHere] = useState<Set<string>>(new Set());
  const [at, setAt] = useState<string | null>(startAt);
  const [now, setNow] = useState(Date.now());
  const [waited, setWaited] = useState(0);
  const starting = useRef(false);
  const ch = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    const sb = createClient();
    const c = sb.channel(channel, { config: { presence: { key: me.id } } });
    c.on('presence', { event: 'sync' }, () => setHere(new Set(Object.keys(c.presenceState()))))
      .on('broadcast', { event: 'start' }, ({ payload }) => setAt((payload as { at: string }).at))
      .subscribe(async (st) => { if (st === 'SUBSCRIBED') await c.track({ name: me.name }); });
    ch.current = c;
    return () => { sb.removeChannel(c); };
  }, [channel, me.id, me.name]);

  const both = here.has(me.id) && here.has(opp.id);

  // kad su oboje tu, domaćin zakaže start (server čuva zajedničko vrijeme)
  useEffect(() => {
    if (!both || at || starting.current) return;
    if (!host) return;
    starting.current = true;
    startLive(duelId).then((r) => {
      if (r.at) {
        setAt(r.at);
        ch.current?.send({ type: 'broadcast', event: 'start', payload: { at: r.at } });
      }
    });
  }, [both, at, host, duelId]);

  useEffect(() => {
    const t = setInterval(() => { setNow(Date.now()); setWaited((w) => w + 1); }, 250);
    return () => clearInterval(t);
  }, []);

  const left = at ? Math.ceil((new Date(at).getTime() - now) / 1000) : null;
  useEffect(() => {
    if (left != null && left <= 0) router.replace(playHref);
  }, [left, playHref, router]);

  const waitedSec = Math.floor(waited / 4);
  const Player = ({ p, on }: { p: P; on: boolean }) => (
    <div className="flex flex-col items-center gap-2">
      <span className={`rounded-full p-1 transition-opacity ${on ? 'opacity-100' : 'opacity-40'}`}><Avatar name={p.name} size={76} ring={on ? 'red' : undefined} /></span>
      <span className="text-[15px] font-semibold">{p.name}</span>
      <span className={`text-[12px] ${on ? 'text-ok' : 'text-muted'}`}>{on ? '● spreman' : 'čeka se…'}</span>
    </div>
  );

  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center gap-8 px-5 py-10 text-center">
      <span className="eyebrow text-red-text">🔴 Uživo · {kind === 'penali' ? '⚽ Penali' : '⏱ 60 sekundi'}</span>
      <div className="flex items-center justify-center gap-6">
        <Player p={me} on={here.has(me.id)} />
        <span className="h-display text-[28px] text-muted">VS</span>
        <Player p={opp} on={here.has(opp.id)} />
      </div>
      {left != null ? (
        <p key={left} className="h-display animate-count text-[96px] leading-none" aria-live="assertive">{Math.max(left, 1)}</p>
      ) : (
        <p className="text-[16px] text-text-soft" aria-live="polite">
          {both ? 'Oboje ste tu – krećemo…' : host ? `Poziv je poslan. ${opp.name} ga vidi ako je u aplikaciji.` : `Čekamo ${opp.name}…`}
        </p>
      )}
      {left == null && (
        <div className="flex flex-col gap-2">
          {host && waitedSec >= 20 && (
            <button type="button" onClick={async () => { await liveToAsync(duelId); router.replace(playHref.replace('?uzivo=1', '')); }} className="btn-primary w-full">
              Ne čekaj – igraj sad, {opp.name} kasnije
            </button>
          )}
          <Link href="/igre" className="text-[14px] text-muted underline">Natrag na Igre</Link>
          {host && waitedSec < 20 && <p className="text-[12px] text-muted">Ako ne dođe, za {20 - waitedSec} s možeš igrati bez čekanja.</p>}
        </div>
      )}
    </main>
  );
}
