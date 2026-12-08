'use server';

import { redirect } from 'next/navigation';
import { normalizeUsername, usernameToEmail } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

/** Korisničko ime → e-mail računa. Računi koje admin napravi imaju interni e-mail,
 *  a račun napravljen ručno u Supabaseu može imati pravi e-mail – zato ga tražimo po profilu. */
async function emailFor(login: string) {
  if (login.includes('@')) return login.trim().toLowerCase();
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id').eq('username', normalizeUsername(login)).maybeSingle();
  if (profile) {
    const { data } = await admin.auth.admin.getUserById(profile.id);
    if (data.user?.email) return data.user.email;
  }
  return usernameToEmail(login);
}

export type FormState = { error?: string; ok?: string } | undefined;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const username = String(form.get('username') ?? '');
  const password = String(form.get('password') ?? '');
  if (!username || !password) return { error: 'Upiši korisničko ime i lozinku.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: await emailFor(username), password });
  if (error) return { error: 'Krivo korisničko ime ili lozinka.' };
  const next = String(form.get('next') ?? '');
  // samo putanje unutar aplikacije (ne vanjski linkovi)
  redirect(/^\/[a-z0-9/_-]*$/i.test(next) && !next.startsWith('//') ? next : '/');
}

export async function signOut() {
  const supabase = await createClient();
  // samo ovaj uređaj: briše kolačiće i poništava ovu sesiju (ostali uređaji ostaju prijavljeni)
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/prijava');
}
