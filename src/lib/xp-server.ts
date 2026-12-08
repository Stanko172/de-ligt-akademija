import 'server-only';
import { createAdminClient } from './supabase/admin';
import { XP, type XpSource } from './xp';

/** Dodaj XP (uz dnevni strop po izvoru; isti ref se ne broji dvaput). Nikad ne ruši igru ako ne uspije. */
export async function awardXp(userId: string, source: XpSource, amount: number, ref: string, teamId?: number | null) {
  try {
    let team = teamId;
    if (team === undefined) {
      const { data } = await createAdminClient().from('profiles').select('team_id').eq('id', userId).maybeSingle();
      team = data?.team_id ?? null;
    }
    const { data } = await createAdminClient().rpc('award_xp', { p_user: userId, p_team: team, p_source: source, p_amount: Math.round(amount), p_ref: ref, p_cap: XP[source].cap });
    return (data as number) ?? 0;
  } catch (e) {
    console.error('XP nije dodan', e);
    return 0;
  }
}

/** XP ovaj tjedan po članovima ekipe (za "Igrača tjedna"). */
export async function teamXpThisWeek(teamId: number | null) {
  if (!teamId) return [] as { user_id: string; xp: number }[];
  const now = new Date();
  const local = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Sarajevo' }));
  const monday = new Date(local);
  monday.setDate(local.getDate() - ((local.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  const since = new Date(now.getTime() - (local.getTime() - monday.getTime())).toISOString();
  const { data } = await createAdminClient().from('xp_events').select('user_id,amount').eq('team_id', teamId).gte('created_at', since);
  const m = new Map<string, number>();
  for (const e of data ?? []) m.set(e.user_id, (m.get(e.user_id) ?? 0) + e.amount);
  return [...m.entries()].map(([user_id, xp]) => ({ user_id, xp })).sort((a, b) => b.xp - a.xp);
}

export async function myXpThisWeek(userId: string) {
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data } = await createAdminClient().from('xp_events').select('source,amount').eq('user_id', userId).gte('created_at', since);
  return data ?? [];
}
