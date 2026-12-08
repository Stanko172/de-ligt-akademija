import { cache } from 'react';
import 'server-only';
import { normalizeUsername, usernameToEmail } from './auth';
import { createAdminClient } from './supabase/admin';
import { isPwned, PWNED_MESSAGE } from './password';
import { createClient } from './supabase/server';

export type Team = { id: number; name: string; invite_code: string; status: 'pending' | 'active' | 'rejected'; created_by: string | null; created_at: string };

/** Ekipa po id-u; unutar jednog zahtjeva (layout + stranica) dohvaća se samo jednom. */
export const teamById = cache(async (id: number | null | undefined): Promise<Team | null> => {
  if (!id) return null;
  const { data } = await createAdminClient().from('teams').select('*').eq('id', id).maybeSingle<Team>();
  return data;
});

export async function teamByCode(code: string): Promise<Team | null> {
  if (!/^[a-f0-9]{6,24}$/.test(code)) return null;
  const { data } = await createAdminClient().from('teams').select('*').eq('invite_code', code).maybeSingle<Team>();
  return data;
}

export function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://de-ligt-akademija.vercel.app');
}

export function inviteUrl(code: string) {
  return `${siteUrl()}/pozivnica/${code}`;
}

export type SignupInput = { name: string; username: string; password: string };

/** Provjera podataka za novi račun (isto za pozivnicu i novu ekipu). */
export function validateSignup(form: FormData): { input?: SignupInput; error?: string } {
  const name = String(form.get('name') ?? '').trim().slice(0, 40);
  const username = normalizeUsername(String(form.get('username') ?? ''));
  const password = String(form.get('password') ?? '');
  if (name.length < 2) return { error: 'Upiši ime (kako te ekipa zove).' };
  if (username.length < 2 || username.length > 32) return { error: 'Korisničko ime: 2–32 znaka, slova i brojke, bez razmaka.' };
  if (password.length < 8) return { error: 'Lozinka mora imati barem 8 znakova.' };
  return { input: { name, username, password } };
}

/** Napravi račun, upiši ga u ekipu i odmah prijavi. */
export async function createAccountAndSignIn(input: SignupInput, teamId: number | null, teamRole: 'admin' | 'member'): Promise<{ error?: string; userId?: string }> {
  if (await isPwned(input.password)) return { error: PWNED_MESSAGE };
  const admin = createAdminClient();
  // kočnica protiv masovnog otvaranja računa (botovi): najviše 60 novih računa u sat vremena
  const { count: recent } = await admin.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 3600000).toISOString());
  if ((recent ?? 0) >= 60) return { error: 'Trenutno se otvara previše računa. Probaj za sat vremena.' };
  const email = usernameToEmail(input.username);
  const { data, error } = await admin.auth.admin.createUser({ email, password: input.password, email_confirm: true });
  if (error || !data.user) return { error: error?.message.toLowerCase().includes('already') ? 'To korisničko ime je zauzeto, probaj drugo.' : 'Račun se nije mogao napraviti. Probaj ponovno.' };
  const { error: pErr } = await admin.from('profiles').insert({
    id: data.user.id,
    username: input.username,
    display_name: input.name,
    role: 'member',
    must_change_password: false,
    team_id: teamId,
    team_role: teamRole,
  });
  if (pErr) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: pErr.message.includes('duplicate') ? 'To korisničko ime je zauzeto, probaj drugo.' : 'Račun se nije mogao napraviti. Probaj ponovno.' };
  }
  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password: input.password });
  return { userId: data.user.id };
}

export async function teamMembers(teamId: number | null | undefined) {
  if (!teamId) return [] as { id: string; display_name: string; username: string; team_role: string }[];
  const { data } = await createAdminClient().from('profiles').select('id,display_name,username,team_role').eq('team_id', teamId).order('display_name');
  return data ?? [];
}
