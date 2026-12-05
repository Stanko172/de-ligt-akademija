'use client';

import { useState, useTransition } from 'react';
import { markFlagsReviewed, resolveFlags, sendFlagsToAi } from '../actions';

export function ResolveButtons({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" disabled={pending} onClick={() => start(() => resolveFlags(id, 'restore'))} className="btn-ghost btn-sm">Vrati u trening</button>
      <button type="button" disabled={pending} onClick={() => start(() => resolveFlags(id, 'archive'))} className="btn-ghost btn-sm">Arhiviraj</button>
    </>
  );
}

export function SendToAi({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await sendFlagsToAi(id);
            setFailed(!r.ok);
          })
        }
        className="btn-primary btn-sm"
      >
        {pending ? 'AI radi…' : '✦ Pošalji AI-ju'}
      </button>
      {failed && <span className="self-center text-[13px] text-warn">AI nije uspio, probaj opet ili riješi ručno.</span>}
    </>
  );
}

export function MarkReviewed({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => markFlagsReviewed(id))} className="btn-primary btn-sm">
      {pending ? '…' : '✓ Pregledano'}
    </button>
  );
}
