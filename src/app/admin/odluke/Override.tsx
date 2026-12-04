'use client';

import { useTransition } from 'react';
import { overrideJudgement } from '../actions';

export function Override({ id, current }: { id: number; current: string | null }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <button type="button" disabled={pending} onClick={() => start(() => overrideJudgement(id, 'correct'))} className={`${current === 'correct' ? 'btn-primary' : 'btn-ghost'} btn-sm`}>Točno</button>
      <button type="button" disabled={pending} onClick={() => start(() => overrideJudgement(id, 'wrong'))} className={`${current === 'wrong' ? 'btn-primary' : 'btn-ghost'} btn-sm`}>Netočno</button>
    </div>
  );
}
