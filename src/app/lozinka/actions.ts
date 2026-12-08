'use server';

import { redirect } from 'next/navigation';
import { getMe } from '@/lib/auth';
import { isPwned, PWNED_MESSAGE } from '@/lib/password';
import type { FormState } from '../prijava/actions';

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const me = await getMe();
  if (!me) redirect('/prijava');
  const pw = String(form.get('password') ?? '');
  const again = String(form.get('again') ?? '');
  if (pw.length < 8) return { error: 'Lozinka mora imati barem 8 znakova.' };
  if (pw !== again) return { error: 'Lozinke se ne podudaraju.' };
  if (await isPwned(pw)) return { error: PWNED_MESSAGE };

  const { error } = await me.supabase.auth.updateUser({ password: pw });
  if (error) return { error: 'Nije uspjelo: ' + error.message };
  await me.supabase.rpc('password_changed');
  redirect('/');
}
