'use client';

import { useTransition } from 'react';
import { deleteDraft, publishUpload } from '../../actions';

export function DiscardDraft({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => deleteDraft(id))} className="btn-ghost btn-sm">
      {pending ? 'Mičem…' : 'Odbaci'}
    </button>
  );
}

export function PublishAll({ uploadId, count }: { uploadId: number; count: number }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending || count === 0} onClick={() => start(() => publishUpload(uploadId))} className="btn-primary">
      {pending ? 'Objavljujem…' : `Objavi sve (${count})`}
    </button>
  );
}
