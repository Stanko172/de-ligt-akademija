'use server';

import { revalidatePath } from 'next/cache';
import { requireMember } from '@/lib/auth';
import { NOTIFY_KINDS, type NotifyPrefs } from '@/lib/notify';
import { notify, removeSubscription, saveSubscription, vapidPublicKey } from '@/lib/push';
import { createAdminClient } from '@/lib/supabase/admin';

export async function pushKey() {
  await requireMember();
  return vapidPublicKey();
}

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Uključi obavijesti na ovom uređaju i (ako su zadane) uključi te vrste. */
export async function subscribePush(sub: Sub, turnOn: string[] = []) {
  const { profile } = await requireMember();
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return { error: 'Neispravna pretplata.' };
  await saveSubscription(profile.id, sub);
  if (turnOn.length) await patchPrefs(profile.id, Object.fromEntries(turnOn.filter(isKind).map((k) => [k, true])));
  revalidatePath('/profil');
  return {};
}

export async function unsubscribePush(endpoint: string) {
  const { profile } = await requireMember();
  await removeSubscription(profile.id, endpoint);
  revalidatePath('/profil');
}

export async function setNotifyPref(kind: string, on: boolean) {
  const { profile } = await requireMember();
  if (!isKind(kind)) return;
  await patchPrefs(profile.id, { [kind]: on });
  revalidatePath('/profil');
}

/** Probna obavijest (ne broji se u dnevni limit drugih jer ima svoj ref). */
export async function testPush() {
  const { profile } = await requireMember();
  const admin = createAdminClient();
  // probna smije proći i kad nije uključena nijedna vrsta: privremeno je šaljemo kao 'duel' samo ako je uključen, inače izravno
  const { data } = await admin.from('profiles').select('notify').eq('id', profile.id).single();
  const prefs = (data?.notify ?? {}) as NotifyPrefs;
  const kind = (NOTIFY_KINDS.find((k) => prefs[k.id])?.id ?? null);
  if (!kind) return { error: 'Uključi barem jednu vrstu obavijesti.' };
  const ok = await notify(profile.id, kind, `test-${Date.now()}`, { title: '⚽ Radi!', body: 'Ovako će izgledati obavijesti De Ligt Akademije.', url: '/profil' });
  return ok ? {} : { error: 'Nije poslano – tiho vrijeme (22–8 h) ili je danas već poslano 2 obavijesti.' };
}

function isKind(k: string): k is (typeof NOTIFY_KINDS)[number]['id'] {
  return NOTIFY_KINDS.some((x) => x.id === k);
}

async function patchPrefs(userId: string, patch: NotifyPrefs) {
  const admin = createAdminClient();
  const { data } = await admin.from('profiles').select('notify').eq('id', userId).single();
  await admin.from('profiles').update({ notify: { ...((data?.notify ?? {}) as NotifyPrefs), ...patch } }).eq('id', userId);
}
