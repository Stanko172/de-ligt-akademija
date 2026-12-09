'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import type { ClientEvent } from '@/lib/analytics';

/**
 * Bilježi otvorene stranice, početak sesije (je li aplikacija instalirana, mobitel ili računalo)
 * i greške u pregledniku. Šalje u paketima na /api/e; bez kolačića i vanjskih servisa.
 */
const queue: ClientEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let session = '';

function sessionId() {
  if (session) return session;
  try {
    session = sessionStorage.getItem('dl-s') ?? '';
    if (!session) {
      session = Math.random().toString(36).slice(2, 12);
      sessionStorage.setItem('dl-s', session);
      queue.push({ name: 'session', path: location.pathname, props: {
        standalone: window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
        mobile: /Mobi|Android|iPhone/i.test(navigator.userAgent),
      } });
    }
  } catch {
    session = session || Math.random().toString(36).slice(2, 12);
  }
  return session;
}

function flush() {
  timer = null;
  if (!queue.length) return;
  const body = JSON.stringify({ session: sessionId(), events: queue.splice(0, 20) });
  try {
    if (!(navigator.sendBeacon && navigator.sendBeacon('/api/e', new Blob([body], { type: 'application/json' })))) {
      fetch('/api/e', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
    }
  } catch {}
}

function track(e: ClientEvent) {
  sessionId();
  queue.push(e);
  if (!timer) timer = setTimeout(flush, 2000);
}

export function Tracker() {
  const path = usePathname();
  const last = useRef('');

  useEffect(() => {
    if (!path || path === last.current || path.startsWith('/admin')) return;
    last.current = path;
    track({ name: 'view', path });
  }, [path]);

  useEffect(() => {
    let errors = 0;
    const onError = (msg: string) => {
      if (++errors > 5) return; // jedna pokvarena stranica ne smije zatrpati bazu
      track({ name: 'error', path: location.pathname, props: { message: msg.slice(0, 300) } });
    };
    const err = (ev: ErrorEvent) => onError(ev.message || 'Nepoznata greška');
    const rej = (ev: PromiseRejectionEvent) => onError(String((ev.reason as { message?: string })?.message ?? ev.reason ?? 'Odbijeno obećanje'));
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('error', err);
    window.addEventListener('unhandledrejection', rej);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('error', err);
      window.removeEventListener('unhandledrejection', rej);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  return null;
}
