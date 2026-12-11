'use client';

import type { RealtimeChannel } from '@supabase/supabase-js';
import { gameMeta } from '@/lib/games';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { liveToAsync, pendingLiveInvite } from '@/app/(app)/igre/actions';
import { createClient } from '@/lib/supabase/client';

export type Invite = { duelId: number; from: string; fromName: string; kind: string; to: string };
type Ctx = { online: Set<string>; invite: (i: Invite) => void; decline: (i: Invite) => void };

const LiveCtx = createContext<Ctx>({ online: new Set(), invite: () => {}, decline: () => {} });
export const useLive = () => useContext(LiveCtx);

/** Tko je iz ekipe trenutno u aplikaciji + pozivi na igru uživo. */
export function LiveProvider({ channel, me, children }: { channel: string | null; me: { id: string; name: string }; children: ReactNode }) {
  const router = useRouter();
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [incoming, setIncoming] = useState<Invite | null>(null);
  const ch = useRef<RealtimeChannel | null>(null);
  const dismissed = useRef<Set<number>>(new Set());
  const show = (p: Invite) => { if (!dismissed.current.has(p.duelId)) setIncoming(p); };

  // poziv koji je stigao dok nisi bio u aplikaciji (ili je broadcast promašen)
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') pendingLiveInvite().then((p) => p && show(p)).catch(() => {}); };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  useEffect(() => {
    if (!channel) return;
    const sb = createClient();
    const c = sb.channel(channel, { config: { presence: { key: me.id } } });
    c.on('presence', { event: 'sync' }, () => setOnline(new Set(Object.keys(c.presenceState()))))
      .on('broadcast', { event: 'invite' }, ({ payload }) => {
        const p = payload as Invite;
        if (p.to === me.id) show(p);
      })
      .on('broadcast', { event: 'cancel' }, ({ payload }) => {
        const p = payload as Invite;
        setIncoming((cur) => (cur && cur.duelId === p.duelId ? null : cur));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await c.track({ name: me.name, at: Date.now() });
      });
    ch.current = c;
    return () => {
      ch.current = null;
      sb.removeChannel(c);
    };
  }, [channel, me.id, me.name]);

  const value = useMemo<Ctx>(() => ({
    online,
    invite: (i) => ch.current?.send({ type: 'broadcast', event: 'invite', payload: i }),
    decline: (i) => ch.current?.send({ type: 'broadcast', event: 'decline', payload: i }),
  }), [online]);

  // poziv istječe nakon 2 min (isto kao obavijest i prelazak u običan izazov)
  useEffect(() => {
    if (!incoming) return;
    const t = setTimeout(() => { dismissed.current.add(incoming.duelId); setIncoming(null); }, 120000);
    if ('vibrate' in navigator) navigator.vibrate([60, 60, 60]);
    return () => clearTimeout(t);
  }, [incoming]);

  return (
    <LiveCtx.Provider value={value}>
      {children}
      {incoming && (
        <div role="alertdialog" aria-labelledby="live-invite" className="fixed inset-x-3 top-3 z-[60] mx-auto max-w-[480px] animate-enter rounded-[22px] border border-red/40 bg-bg/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex items-center gap-3">
            <span aria-hidden className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red opacity-70" /><span className="relative inline-flex h-3 w-3 rounded-full bg-red" /></span>
            <p id="live-invite" className="flex-1 text-[15px]"><strong>{incoming.fromName}</strong> te izaziva <strong>uživo</strong> – {gameMeta(incoming.kind)?.icon} {gameMeta(incoming.kind)?.label}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { dismissed.current.add(incoming.duelId); value.decline(incoming); liveToAsync(incoming.duelId).then(() => router.refresh()); setIncoming(null); }} className="btn-ghost btn-sm">Ne sad</button>
            <button type="button" onClick={() => { const d = incoming.duelId; dismissed.current.add(d); setIncoming(null); router.push(`/igraj/uzivo/${d}`); }} className="btn-primary btn-sm">Prihvati</button>
          </div>
        </div>
      )}
    </LiveCtx.Provider>
  );
}
