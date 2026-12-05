'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FORMAT_LABELS, GEN_FORMATS, TOPICS } from '@/lib/topics';
import { generateNow } from '../../generator/actions';

/** Jedno pitanje po uputi: ide kroz cijeli generator (pretraga weba, Wikipedija, duplikati, provjera činjenica, AI urednik). */
export function AiCreate() {
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [format, setFormat] = useState('');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const sel = 'min-h-10 rounded-[10px] border border-line-strong bg-bg px-3 text-[14px]';

  async function go() {
    setBusy(true);
    setMsg('');
    const { id } = await generateNow(topic, { prompt, formats: format ? [format] : undefined, count: 1 });
    if (!id) {
      setMsg('Generator upravo radi – pričekaj da završi pa pokušaj ponovno.');
      setBusy(false);
      return;
    }
    router.push('/admin/generator');
  }

  return (
    <div className="card flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-[15px] font-semibold">✦ Napravi s AI</span>
        <span className="text-[13px] text-muted">Napiši što želiš – AI potraži na webu, složi pitanje, provjeri činjenice i duplikate. Tijek pratiš u AI generatoru (oko 1–2 min).</span>
      </div>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        rows={3}
        maxLength={2000}
        placeholder="Npr. „Pitanje o Lakićevoj sezoni u Kaiserslauternu” ili „Postava Hajduka protiv Ajaxa 1995.”"
        className="field bg-bg text-[15px]"
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-text-soft">Vrsta</span>
          <select value={format} onChange={(e) => setFormat(e.target.value)} className={sel}>
            <option value="">AI bira</option>
            {GEN_FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABELS[f] ?? f}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-text-soft">Tema</span>
          <select value={topic} onChange={(e) => setTopic(e.target.value)} className={sel}>
            <option value="">AI bira</option>
            {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <button type="button" onClick={go} disabled={busy || prompt.trim().length < 5} className="btn-primary btn-sm">
          {busy ? 'Pokrećem…' : '✦ Napravi pitanje'}
        </button>
      </div>
      {msg && <p className="text-[14px] text-warn">{msg}</p>}
    </div>
  );
}
