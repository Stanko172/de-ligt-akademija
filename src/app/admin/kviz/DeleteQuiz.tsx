'use client';

import { useTransition } from 'react';
import { deleteQuiz } from '../actions';

export function DeleteQuiz({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} className="btn-ghost btn-sm"
      onClick={() => { if (confirm('Obrisati ovaj kviz i odgovore ekipe?')) start(() => deleteQuiz(id)); }}>
      {pending ? 'Brišem…' : 'Obriši'}
    </button>
  );
}
