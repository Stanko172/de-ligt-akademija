'use client';

import { pushKey, subscribePush } from '@/app/(app)/obavijesti/actions';

export type PushSupport = 'ok' | 'ios-install' | 'unsupported' | 'denied';

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (ios && !standalone) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

function b64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function currentSubscription() {
  if (!('serviceWorker' in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Traži dozvolu (samo nakon klika korisnika) i spremi pretplatu ovog uređaja. */
export async function enablePush(turnOn: string[] = []): Promise<{ error?: string }> {
  const s = pushSupport();
  if (s === 'ios-install') return { error: 'Na iPhoneu najprije dodaj aplikaciju na početni zaslon.' };
  if (s === 'unsupported') return { error: 'Ovaj preglednik ne podržava obavijesti.' };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { error: 'Obavijesti nisu dopuštene. Možeš ih uključiti u postavkama preglednika.' };
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  const key = await pushKey();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  return subscribePush(json, turnOn);
}
