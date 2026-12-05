'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { extractBatch, finishExtraction, startUpload } from '../actions';

const BATCH = 20;

export function UploadFlow({ hasAi }: { hasAi: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get('file') as File | null;
    if (!file || !file.size) return setError('Odaberi PPTX ili PDF.');
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pptx' && ext !== 'pdf') return setError('Podržani su samo .pptx i .pdf.');
    setError(null);
    setBusy(true);
    try {
      setStatus('Šaljem prezentaciju…');
      const path = `${new Date().toISOString().slice(0, 10)}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`;
      const { error: upErr } = await createClient().storage.from('prezentacije').upload(path, file, { contentType: file.type || undefined });
      if (upErr) throw new Error(upErr.message);

      setStatus('Čitam slajdove…');
      const { id, count } = await startUpload({ path, kind: ext, quiz_date: String(form.get('date') ?? ''), venue: String(form.get('venue') ?? '') });

      let added = 0;
      const batches = Math.ceil(count / BATCH);
      for (let b = 0; b < batches; b++) {
        const from = b * BATCH + 1;
        const to = Math.min(count, (b + 1) * BATCH);
        setStatus(`AI izvlači pitanja: slajdovi ${from}–${to} od ${count} (dosad ${added})…`);
        setProgress(Math.round((b / batches) * 100));
        added += (await extractBatch(id, from, to)).added;
      }
      await finishExtraction(id);
      setProgress(100);
      router.push(`/admin/prezentacija/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nešto je pošlo krivo.');
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card grid gap-4 md:grid-cols-2">
      <label className="flex flex-col gap-2"><span className="label">Datum kviza</span><input type="date" name="date" className="field" disabled={busy} /></label>
      <label className="flex flex-col gap-2"><span className="label">Lokal</span><input name="venue" placeholder="npr. Caffe bar Centar" className="field" disabled={busy} /></label>
      <label className="flex flex-col gap-2 md:col-span-2"><span className="label">Prezentacija (.pptx ili .pdf)</span>
        <input type="file" name="file" accept=".pptx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation" disabled={busy}
          className="field file:mr-4 file:rounded-[10px] file:border-0 file:bg-surface-2 file:px-4 file:py-2 file:text-text" />
      </label>
      {!hasAi && <p className="text-[14px] text-warn md:col-span-2">AI ključ (ANTHROPIC_API_KEY) nije postavljen, pa izvlačenje pitanja neće raditi.</p>}
      <div className="flex flex-col gap-3 md:col-span-2">
        <button disabled={busy || !hasAi} className="btn-primary self-start">{busy ? 'Radim…' : 'Izvuci pitanja'}</button>
        {status && (
          <div className="flex flex-col gap-2" aria-live="polite">
            <div className="h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-red transition-[width]" style={{ width: `${progress}%` }} /></div>
            <span className="text-[14px] text-text-soft">{status}</span>
          </div>
        )}
        {error && <p role="alert" className="text-[14px] text-red-text">{error}</p>}
      </div>
      <p className="text-[13px] leading-relaxed text-muted md:col-span-2">
        Pitanja ne idu u trening, nego u materijal za AI generator. Ne bilježi se tko je što znao na kvizu, ni plasman.
      </p>
    </form>
  );
}
