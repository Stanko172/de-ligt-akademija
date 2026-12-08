import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createAdminClient } from './supabase/admin';
import { createClient } from './supabase/server';
import type { Team } from './teams';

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
  duel_rating?: number;
  duel_games?: number;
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
  // profil i ekipa u jednom upitu (token je već provjeren gore, pa smije admin klijent)
  // profiles↔teams imaju dvije veze (team_id i teams.created_by), pa vezu treba imenovati
  const { data: row, error } = await createAdminClient().from('profiles').select('*, team:teams!profiles_team_id_fkey(*)').eq('id', user.id).maybeSingle<Profile & { team: Team | null }>();
  if (error) throw new Error(`Profil se nije učitao: ${error.message}`);
  if (!row) return null;
  const { team, ...profile } = row;
  return { user, profile: profile as Profile, team, supabase };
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

/** Samo id prijavljenog korisnika (lokalna provjera tokena, bez upita u bazu) – za brze akcije u igri. */
export const getMyId = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});
