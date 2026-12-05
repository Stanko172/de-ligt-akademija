'use client';

import { useTransition } from 'react';
import { resolveFlags } from '../actions';

export function ResolveButtons({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <button type="button" disabled={pending} onClick={() => start(() => resolveFlags(id, 'restore'))} className="btn-ghost btn-sm">Vrati u trening</button>
      <button type="button" disabled={pending} onClick={() => start(() => resolveFlags(id, 'archive'))} className="btn-primary btn-sm">Arhiviraj</button>
    </div>
  );
}
