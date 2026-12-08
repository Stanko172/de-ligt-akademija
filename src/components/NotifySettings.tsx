'use client';

import { useEffect, useState, useTransition } from 'react';
import { setNotifyPref, testPush, unsubscribePush } from '@/app/(app)/obavijesti/actions';
import { NOTIFY_KINDS, type NotifyPrefs } from '@/lib/notify';
import { currentSubscription, enablePush, pushSupport, type PushSupport } from './push-client';

/** Postavke obavijesti u Profilu: uređaj + prekidači po vrsti (sve isključeno dok korisnik ne uključi). */
export function NotifySettings({ prefs }: { prefs: NotifyPrefs }) {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [device, setDevice] = useState<boolean | null>(null);
  const [on, setOn] = useState<NotifyPrefs>(prefs);
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();

  useEffect(() => {
    setSupport(pushSupport());
    currentSubscription().then((s) => setDevice(!!s)).catch(() => setDevice(false));
  }, []);

  const toggle = (k: string, v: boolean) => start(async () => {
    setMsg('');
    if (v && !device) {
      const r = await enablePush([k]);
      if (r.error) { setMsg(r.error); return; }
      setDevice(true);
    } else {
      await setNotifyPref(k, v);
    }
    setOn((p) => ({ ...p, [k]: v }));
  });

  if (support === null) return null;

  return (
    <div className="card flex flex-col gap-1 p-0">
      {support === 'ios-install' && (
        <div className="flex flex-col gap-1.5 border-b border-line px-4 py-3.5 text-[14px]">
          <strong>Na iPhoneu obavijesti rade iz aplikacije na početnom zaslonu</strong>
          <span className="text-text-soft">U Safariju dodirni <span aria-label="Podijeli">⎋ Podijeli</span> → „Dodaj na početni zaslon”, otvori De Ligt Akademiju odande i ovdje uključi obavijesti.</span>
        </div>
      )}
      {support === 'denied' && <p className="border-b border-line px-4 py-3.5 text-[14px] text-warn">Obavijesti su blokirane u pregledniku. Dopusti ih u postavkama stranice pa se vrati ovdje.</p>}
      {support === 'unsupported' && <p className="border-b border-line px-4 py-3.5 text-[14px] text-muted">Ovaj preglednik ne podržava obavijesti.</p>}
      <ul className="divide-y divide-line">
        {NOTIFY_KINDS.map((k) => {
          const checked = !!on[k.id] && !!device;
          return (
            <li key={k.id}>
              <label className="flex min-h-[64px] cursor-pointer items-center gap-3 px-4 py-3">
                <span aria-hidden className="text-[20px]">{k.icon}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-semibold">{k.label}</span>
                  <span className="text-[13px] text-muted">{k.hint}</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={checked}
                  disabled={pending || support !== 'ok'}
                  onChange={(e) => toggle(k.id, e.target.checked)}
                  className="peer sr-only"
                />
                <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-surface-2 transition-colors peer-checked:bg-ok peer-disabled:opacity-40 peer-focus-visible:ring-2 peer-focus-visible:ring-red-text after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
              </label>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 text-[13px] text-muted">
        <span className="flex-1">Najviše 2 obavijesti dnevno, nikad od 22 do 8 h.</span>
        {device && Object.values(on).some(Boolean) && (
          <>
            <button type="button" disabled={pending} onClick={() => start(async () => { const r = await testPush(); setMsg(r.error ?? 'Poslano – zaključaj ekran ili prebaci se u drugu aplikaciju da je vidiš.'); })} className="underline hover:text-text">Pošalji probnu</button>
            <button type="button" disabled={pending} onClick={() => start(async () => { const s = await currentSubscription(); if (s) { await unsubscribePush(s.endpoint); await s.unsubscribe(); } setDevice(false); setMsg('Obavijesti su isključene na ovom uređaju.'); })} className="underline hover:text-text">Isključi na ovom uređaju</button>
          </>
        )}
      </div>
      {msg && <p role="status" className="border-t border-line px-4 py-3 text-[14px] text-text-soft">{msg}</p>}
    </div>
  );
}
