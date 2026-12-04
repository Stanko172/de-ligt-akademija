'use server';

import { redirect } from 'next/navigation';
import { usernameToEmail } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export type FormState = { error?: string; ok?: string } | undefined;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const username = String(form.get('username') ?? '');
  const password = String(form.get('password') ?? '');
  if (!username || !password) return { error: 'Upiši korisničko ime i lozinku.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
  if (error) return { error: 'Krivo korisničko ime ili lozinka.' };
  redirect('/');
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/prijava');
}
