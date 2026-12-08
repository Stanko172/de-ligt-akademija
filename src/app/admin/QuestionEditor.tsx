'use client';

import { useActionState, useState } from 'react';
import type { Question } from '@/lib/data';
import { KINDS } from '@/lib/kinds';
import { FORMATS, TOPICS } from '@/lib/topics';
import { saveQuestion } from './actions';

export function QuestionEditor({ q, back, compact = false }: { q?: Partial<Question>; back?: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(saveQuestion, undefined);
  const [format, setFormat] = useState(q?.format ?? 'Otvoreno');
  const list = format === 'Nabrajanje' || format === 'Damoklov mač';

  return (
    <form action={action} className="flex flex-col gap-4">
      {q?.id && <input type="hidden" name="id" value={q.id} />}
      {back && <input type="hidden" name="back" value={back} />}
      {compact && <input type="hidden" name="status" value={q?.status ?? 'draft'} />}

      <label className="flex flex-col gap-2"><span className="label">Pitanje</span>
        <textarea name="prompt" defaultValue={q?.prompt} required rows={compact ? 2 : 4} className="field" />
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-2"><span className="label">Odgovor</span><input name="answer" defaultValue={q?.answer} required className="field" /></label>
        <label className="flex flex-col gap-2"><span className="label">Prihvaćene varijante (zarezom)</span><input name="accepted" defaultValue={q?.accepted?.join(', ')} placeholder="Man Utd, United" className="field" /></label>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <label className="flex flex-col gap-2"><span className="label">Vrsta</span>
          <select name="kind" defaultValue={(q as { kind?: string } | undefined)?.kind ?? ''} className="field"><option value="">Automatski</option>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
        </label>
        <label className="flex flex-col gap-2"><span className="label">Format</span>
          <select name="format" value={format} onChange={(e) => setFormat(e.target.value)} className="field">{FORMATS.map((f) => <option key={f}>{f}</option>)}</select>
        </label>
        <label className="flex flex-col gap-2"><span className="label">Težina</span>
          <select name="difficulty" defaultValue={q?.difficulty ?? 3} className="field">{[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{d}</option>)}</select>
        </label>
        {!compact && (
          <label className="flex flex-col gap-2"><span className="label">Status</span>
            <select name="status" defaultValue={q?.status ?? 'active'} className="field"><option value="active">Aktivno</option><option value="draft">Nacrt</option><option value="flagged">Prijavljeno</option><option value="archived">Arhivirano</option></select>
          </label>
        )}
      </div>

      {format === 'ABC' && (
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <label className="flex flex-col gap-2"><span className="label">Opcije (svaka u svoj red)</span>
            <textarea name="options" defaultValue={q?.options?.join('\n')} rows={4} placeholder={'A) …\nB) …\nC) …\nD) …'} className="field" />
          </label>
          <label className="flex flex-col gap-2"><span className="label">Točna opcija</span>
            <select name="correct_option" defaultValue={q?.correct_option ?? ''} className="field"><option value="">–</option>{['A', 'B', 'C', 'D', 'E', 'F'].map((l, i) => <option key={l} value={i}>{l}</option>)}</select>
          </label>
        </div>
      )}

      {list && (
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <label className="flex flex-col gap-2"><span className="label">Stavke (svaka u svoj red; varijante iza |)</span>
            <textarea name="list_items" rows={6} defaultValue={q?.list_items?.map((i) => (i.accepted?.length ? `${i.answer} | ${i.accepted.join(', ')}` : i.answer)).join('\n')} placeholder={'Modrić\nMandžukić | Mandzo\n…'} className="field" />
          </label>
          {format === 'Damoklov mač' && (
            <label className="flex flex-col gap-2"><span className="label">Otkrivena stavka</span><input name="revealed_item" defaultValue={q?.revealed_item ?? ''} className="field" /></label>
          )}
        </div>
      )}

      <fieldset>
        <legend className="label mb-2">Teme</legend>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => (
            <label key={t} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line-strong px-3 text-[14px] has-[:checked]:border-red-text has-[:checked]:text-red-text">
              <input type="checkbox" name="topics" value={t} defaultChecked={q?.topics?.includes(t)} className="accent-red" />{t}
            </label>
          ))}
        </div>
      </fieldset>

      <details className="rounded-[14px] border border-line p-4" open={!compact}>
        <summary className="cursor-pointer text-[14px] font-semibold text-text-soft">Više: objašnjenje, izvor, slika</summary>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-2 md:col-span-2"><span className="label">Objašnjenje nakon odgovora</span><textarea name="explanation" defaultValue={q?.explanation ?? ''} rows={2} className="field" /></label>
          <label className="flex flex-col gap-2"><span className="label">Trik / veza</span><input name="trick" defaultValue={q?.trick ?? ''} className="field" /></label>
          <label className="flex flex-col gap-2"><span className="label">Slika (URL)</span><input name="image_url" defaultValue={q?.image_url ?? ''} className="field" /></label>
          <label className="flex flex-col gap-2"><span className="label">Izvor (link)</span><input name="source_url" defaultValue={q?.source_url ?? ''} className="field" /></label>
          <label className="flex flex-col gap-2"><span className="label">Izvor (naziv)</span><input name="source_label" defaultValue={q?.source_label ?? ''} className="field" /></label>
          <label className="flex items-center gap-3 text-[15px]"><input type="checkbox" name="needs_full_name" defaultChecked={q?.needs_full_name} className="h-5 w-5 accent-red" />Traži puno ime (prezime nije dovoljno)</label>
          <label className="flex items-center gap-3 text-[15px]"><input type="checkbox" name="verified" defaultChecked={q?.verified} className="h-5 w-5 accent-red" />Provjereno</label>
        </div>
      </details>
      {q?.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={q.image_url} alt="" className="max-h-48 self-start rounded-[12px]" />
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className={compact ? 'btn-ghost btn-sm' : 'btn-primary'}>{pending ? 'Spremam…' : 'Spremi'}</button>
        {state?.error && <span role="alert" className="text-[14px] text-red-text">{state.error}</span>}
        {state?.ok && <span className="text-[14px] text-ok">{state.ok}</span>}
      </div>
    </form>
  );
}
