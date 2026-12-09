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
  // AI procjena težine ovdje se više ne radi: novi sadržaj se procijeni sam čim je admin u panelu (AutoCalibrate).
  // Analitika: događaji stariji od 180 dana se brišu.
  await admin.from('app_events').delete().lt('created_at', new Date(Date.now() - 180 * 86400000).toISOString());
  const { data: subs } = await admin.from('push_subscriptions').select('user_id');
  const ids = [...new Set((subs ?? []).map((s) => s.user_id))];
  if (!ids.length) return NextResponse.json({ sent: 0 });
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
  return NextResponse.json({ sent });
}
