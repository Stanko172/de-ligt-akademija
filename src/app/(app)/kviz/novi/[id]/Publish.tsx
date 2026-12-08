'use client';

import { useActionState } from 'react';
import { publishQuiz, type QState } from '../../actions';

export function Publish({ quizId, enough }: { quizId: number; enough: boolean }) {
  const [state, action, pending] = useActionState<QState, FormData>(publishQuiz.bind(null, quizId, false), undefined);
  const [forced, forceAction, forcing] = useActionState<QState, FormData>(publishQuiz.bind(null, quizId, true), undefined);
  const suspicious = !!state?.error?.startsWith('AI sumnja');
  return (
    <div className="flex flex-col gap-2">
      <form action={action}>
        <button disabled={!enough || pending} className="btn-primary w-full">{pending ? 'AI provjerava…' : 'Provjeri i objavi ekipi'}</button>
      </form>
      {!enough && <p className="text-[13px] text-muted">Dodaj barem 3 pitanja.</p>}
      {(state?.error || forced?.error) && <p role="alert" className="text-[14px] text-warn">{forced?.error ?? state?.error}</p>}
      {suspicious && (
        <form action={forceAction}><button disabled={forcing} className="btn-ghost w-full">Objavi svejedno</button></form>
      )}
    </div>
  );
}
