'use client';

import { useTransition } from 'react';
import { deleteReference } from '../../actions';

export function DeleteReference({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => deleteReference(id))} className="btn-ghost btn-sm shrink-0">
      {pending ? 'Mičem…' : 'Makni'}
    </button>
  );
}
