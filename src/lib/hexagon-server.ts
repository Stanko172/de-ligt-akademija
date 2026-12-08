import 'server-only';
import { cache } from 'react';
import { myTopicStats } from './data';
import { hexFromStats } from './hexagon';
import { createAdminClient } from './supabase/admin';

/** Šesterokut igrača (iz njegovih odgovora u treningu i dnevnom kvizu zadnjih 60 dana). */
export const playerHex = cache(async (userId: string) => {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const [stats, { data: plays }] = await Promise.all([
    myTopicStats(admin, userId),
    admin.from('daily_plays').select('answers').eq('user_id', userId).gte('day', since),
  ]);
  const correct = (plays ?? []).flatMap((p) => ((p.answers ?? []) as { verdict: string; points: number }[]).filter((a) => a.verdict === 'correct').map((a) => a.points));
  return { ...hexFromStats(stats, correct), stats };
});
