import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createClient } from './supabase/server';

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  role: 'admin' | 'member';
  must_change_password: boolean;
  focus_topics: string[];
  team_id: number | null;
  team_role: 'admin' | 'member';
  xp?: number;
};

const DOMAIN = process.env.AUTH_EMAIL_DOMAIN || 'clan.deligt.app';

/** Supabase traži e-mail, pa korisničko ime pretvaramo u interni e-mail koji nitko ne vidi. */
export function usernameToEmail(username: string) {
  return `${normalizeUsername(username)}@${DOMAIN}`;
}

export function normalizeUsername(u: string) {
  return u
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9._-]/g, '');
}

export const getMe = cache(async () => {
  const supabase = await createClient();
  // getClaims provjerava token lokalno (bez poziva Supabaseu), pa je svaka stranica brža
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) return null;
  const user = { id: sub };
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single<Profile>();
  if (!profile) return null;
  return { user, profile, supabase };
});

/** Za ekrane člana: mora biti prijavljen i ne smije imati privremenu lozinku. */
export async function requireMember() {
  const me = await getMe();
  if (!me) redirect('/prijava');
  if (me.profile.must_change_password) redirect('/lozinka');
  return me;
}

/** Admin ekipe (ili glavni admin aplikacije). */
export function isTeamAdmin(p: Profile) {
  return p.team_role === 'admin' || p.role === 'admin';
}

export async function requireAdmin() {
  const me = await requireMember();
  if (me.profile.role !== 'admin') redirect('/');
  return me;
}
