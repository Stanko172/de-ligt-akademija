import 'server-only';
import webpush from 'web-push';
import { DAILY_CAP, isQuietHour, type NotifyKind, type NotifyPrefs } from './notify';
import { createAdminClient } from './supabase/admin';

const db = () => createAdminClient();
let cached: { publicKey: string; privateKey: string } | null = null;

/** VAPID ključevi: iz okoline ako postoje, inače ih server jednom sam napravi i čuva u bazi (nitko ih ne mora prepisivati). */
async function vapid() {
  if (cached) return cached;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cached = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return cached;
  }
  const read = async () => {
    const { data } = await db().from('app_secrets').select('value').eq('key', 'vapid').maybeSingle();
    return data ? (JSON.parse(data.value) as { publicKey: string; privateKey: string }) : null;
  };
  let k = await read();
  if (!k) {
    await db().from('app_secrets').upsert({ key: 'vapid', value: JSON.stringify(webpush.generateVAPIDKeys()) }, { onConflict: 'key', ignoreDuplicates: true });
    k = await read();
  }
  cached = k!;
  return cached;
}

export async function vapidPublicKey() {
  return (await vapid()).publicKey;
}

export async function saveSubscription(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  if (!/^https:\/\//.test(sub.endpoint) || sub.endpoint.length > 1000) return;
  await db().from('push_subscriptions').upsert({ user_id: userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { onConflict: 'endpoint' });
}

export async function removeSubscription(userId: string, endpoint: string) {
  await db().from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint);
}

export async function hasSubscription(userId: string) {
  const { count } = await db().from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  return (count ?? 0) > 0;
}

type Payload = { title: string; body: string; url: string; tag?: string };

/**
 * Pošalji obavijest ako ju je korisnik uključio, nije tiho vrijeme, nije premašen dnevni limit
 * i ista obavijest (kind+ref) nije već poslana. Nikad ne baca grešku – obavijest nije bitna za igru.
 */
export async function notify(userId: string, kind: NotifyKind, ref: string, payload: Payload) {
  try {
    if (isQuietHour()) return false;
    const admin = db();
    const [{ data: prof }, { data: subs }] = await Promise.all([
      admin.from('profiles').select('notify').eq('id', userId).maybeSingle(),
      admin.from('push_subscriptions').select('endpoint,p256dh,auth').eq('user_id', userId),
    ]);
    if (!(prof?.notify as NotifyPrefs | undefined)?.[kind] || !subs?.length) return false;
    const dayStart = startOfLocalDay().toISOString();
    const { count } = await admin.from('notification_log').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('sent_at', dayStart).not('ref', 'like', 'test-%');
    if ((count ?? 0) >= DAILY_CAP) return false;
    const { error } = await admin.from('notification_log').insert({ user_id: userId, kind, ref });
    if (error) return false; // već poslano
    const k = await vapid();
    const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://de-ligt-akademija.vercel.app';
    const body = JSON.stringify({ ...payload, tag: payload.tag ?? `${kind}-${ref}` });
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { vapidDetails: { subject: site, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 3600, urgency: kind === 'duel' ? 'high' : 'normal' });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        else console.error('push nije poslan', code);
      }
    }));
    return true;
  } catch (e) {
    console.error('notify', e);
    return false;
  }
}

/** Početak današnjeg dana po lokalnom vremenu (radi i kod ljetnog računanja vremena). */
function startOfLocalDay(now = new Date(), tz = 'Europe/Sarajevo') {
  const [h, m, sec] = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: tz }).format(now).split(':').map(Number);
  return new Date(now.getTime() - ((h * 60 + m) * 60 + sec) * 1000 - now.getMilliseconds());
}
