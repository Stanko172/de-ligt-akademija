import { NextResponse } from 'next/server';
import { dayStreak, localDay } from '@/lib/league';
import { notify } from '@/lib/push';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Navečer: podsjetnik na dnevni kviz onima koji ga danas još nisu odigrali (samo ako su to uključili). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Nije dopušteno' }, { status: 401 });
  }
  const admin = createAdminClient();
  const today = localDay();
  // usput: AI procjena težine za novi sadržaj (npr. ono što je Claude dodao preko dana)
  let calibrated = 0;
  try {
    const { calibrateBatch } = await import('@/lib/calibrate');
    for (let i = 0; i < 6; i++) { const r = await calibrateBatch(); calibrated += r.done; if (!r.done) break; }
  } catch (e) { console.error('kalibracija', e); }
  // i novi Bingo igrači: podaci iz Wikipedije/Wikidate
  let verified = 0;
  try {
    const { verifyBingoBatch } = await import('@/lib/calibrate');
    for (let i = 0; i < 6; i++) { const r = await verifyBingoBatch(); verified += r.ok; if (!r.left || !r.done) break; }
  } catch (e) { console.error('provjera igrača', e); }
  const { data: subs } = await admin.from('push_subscriptions').select('user_id');
  const ids = [...new Set((subs ?? []).map((s) => s.user_id))];
  if (!ids.length) return NextResponse.json({ sent: 0, calibrated, verified });
  const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  const [{ data: people }, { data: plays }] = await Promise.all([
    admin.from('profiles').select('id,notify').in('id', ids),
    admin.from('daily_plays').select('user_id,day,finished_at').in('user_id', ids).gte('day', since).not('finished_at', 'is', null),
  ]);
  let sent = 0;
  for (const p of people ?? []) {
    const prefs = (p.notify ?? {}) as { daily?: boolean; streak?: boolean };
    if (!prefs.daily && !prefs.streak) continue;
    const days = (plays ?? []).filter((x) => x.user_id === p.id).map((x) => x.day as string);
    if (days.includes(today)) continue;
    const streak = dayStreak(days, today);
    const msg = prefs.streak && streak >= 3
      ? { kind: 'streak' as const, title: `🔥 ${streak} dana zaredom – ne prekidaj!`, body: 'Današnji kviz traje 3 minute. Niz se prekida u ponoć.' }
      : prefs.daily ? { kind: 'daily' as const, title: '📅 Današnji kviz te čeka', body: '7 pitanja, ista za sve. Vidi gdje si na ljestvici ekipe.' } : null;
    if (!msg) continue;
    if (await notify(p.id, msg.kind, today, { title: msg.title, body: msg.body, url: '/igraj/dnevni' })) sent++;
  }
  return NextResponse.json({ sent, calibrated, verified });
}
