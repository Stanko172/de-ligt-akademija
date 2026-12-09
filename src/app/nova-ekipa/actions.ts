'use server';

import { redirect } from 'next/navigation';
import { getMe } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { createAccountAndSignIn, teamByCode, validateSignup } from '@/lib/teams';

export type SignupState = { error?: string } | undefined;

/** Novi član preko linka za poziv. */
export async function joinWithInvite(code: string, _: SignupState, form: FormData): Promise<SignupState> {
  const team = await teamByCode(code);
  if (!team || team.status === 'rejected') return { error: 'Ovaj link za poziv više ne vrijedi.' };
  if (team.status !== 'active') return { error: 'Ekipa još čeka odobrenje. Probaj malo kasnije.' };
  const { input, error } = validateSignup(form);
  if (!input) return { error };
  const r = await createAccountAndSignIn(input, team.id, 'member');
  if (r.error) return { error: r.error };
  redirect('/kviz');
}

/** Već prijavljeni korisnik prelazi u ekipu iz linka. */
export async function switchToTeam(code: string) {
  const me = await getMe();
  if (!me) redirect(`/pozivnica/${code}`);
  const team = await teamByCode(code);
  if (!team || team.status !== 'active') redirect(`/pozivnica/${code}`);
  await createAdminClient().from('profiles').update({ team_id: team.id, team_role: 'member' }).eq('id', me.user.id);
  redirect('/ekipa');
}

/** Nova ekipa: osnivač postaje admin ekipe; ekipa radi odmah (glavni admin je može naknadno odbiti). */
export async function createTeam(_: SignupState, form: FormData): Promise<SignupState> {
  const teamName = String(form.get('team') ?? '').trim().slice(0, 40);
  if (teamName.length < 2) return { error: 'Upiši ime ekipe.' };
  const { input, error } = validateSignup(form);
  if (!input) return { error };
  const admin = createAdminClient();
  // zaštita od spama: najviše 20 novih ekipa u zadnja 24 sata
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count: recent } = await admin.from('teams').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if ((recent ?? 0) >= 20) return { error: 'Danas je otvoreno puno novih ekipa. Probaj sutra.' };
  const { data: team, error: tErr } = await admin.from('teams').insert({ name: teamName, status: 'active' }).select('id').single();
  if (tErr || !team) return { error: 'Ekipa se nije mogla napraviti. Probaj ponovno.' };
  const r = await createAccountAndSignIn(input, team.id, 'admin');
  if (r.error) {
    await admin.from('teams').delete().eq('id', team.id);
    return { error: r.error };
  }
  await admin.from('teams').update({ created_by: r.userId }).eq('id', team.id);
  redirect('/ekipa');
}

/** Netko je otvorio link izazova, a nema račun: napravi račun (bez ekipe) i odmah prihvati izazov. */
export async function signupForChallenge(code: string, _: SignupState, form: FormData): Promise<SignupState> {
  const { duelByCode, acceptDuel } = await import('@/lib/duels');
  const d = await duelByCode(code);
  if (!d) return { error: 'Izazov više ne postoji.' };
  const { input, error } = validateSignup(form);
  if (!input) return { error };
  const r = await createAccountAndSignIn(input, null, 'member');
  if (r.error || !r.userId) return { error: r.error };
  const a = await acceptDuel(r.userId, d);
  if (a.error) redirect('/igre');
  redirect(d.kind === 'penali' ? `/igraj/penali/${d.id}` : `/igraj/60/${d.id}`);
}
