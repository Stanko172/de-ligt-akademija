'use server';

import { revalidatePath } from 'next/cache';
import { isTeamAdmin, requireMember } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

/** Admin ekipe makne člana iz ekipe (račun ostaje, samo više nije u ekipi). */
export async function removeFromTeam(userId: string) {
  const { profile } = await requireMember();
  if (!isTeamAdmin(profile) || !profile.team_id || userId === profile.id) return;
  await createAdminClient().from('profiles').update({ team_id: null, team_role: 'member' }).eq('id', userId).eq('team_id', profile.team_id);
  revalidatePath('/ekipa');
}

/** Admin ekipe postavi člana za admina ekipe (ili mu makne to pravo). */
export async function setTeamRole(userId: string, role: 'admin' | 'member') {
  const { profile } = await requireMember();
  if (!isTeamAdmin(profile) || !profile.team_id || userId === profile.id) return;
  await createAdminClient().from('profiles').update({ team_role: role }).eq('id', userId).eq('team_id', profile.team_id);
  revalidatePath('/ekipa');
}

/** Novi link za poziv – stari prestaje vrijediti. */
export async function newInviteCode() {
  const { profile } = await requireMember();
  if (!isTeamAdmin(profile) || !profile.team_id) return;
  const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
  await createAdminClient().from('teams').update({ invite_code: code }).eq('id', profile.team_id);
  revalidatePath('/ekipa');
}

/** Član napravi novu ekipu i postane njen admin (npr. kad nije ni u jednoj). */
export async function startOwnTeam(form: FormData) {
  const { profile } = await requireMember();
  const name = String(form.get('team') ?? '').trim().slice(0, 40);
  if (name.length < 2) return;
  const admin = createAdminClient();
  const { data: team } = await admin.from('teams').insert({ name, status: 'pending', created_by: profile.id }).select('id').single();
  if (!team) return;
  await admin.from('profiles').update({ team_id: team.id, team_role: 'admin' }).eq('id', profile.id);
  revalidatePath('/ekipa');
}
