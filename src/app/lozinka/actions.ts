'use server';

import { redirect } from 'next/navigation';
import { getMe } from '@/lib/auth';
import type { FormState } from '../prijava/actions';

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const me = await getMe();
  if (!me) redirect('/prijava');
  const pw = String(form.get('password') ?? '');
  const again = String(form.get('again') ?? '');
  if (pw.length < 8) return { error: 'Lozinka mora imati barem 8 znakova.' };
  if (pw !== again) return { error: 'Lozinke se ne podudaraju.' };

  const { error } = await me.supabase.auth.updateUser({ password: pw });
  if (error) return { error: 'Nije uspjelo: ' + error.message };
  await me.supabase.rpc('password_changed');
  redirect('/');
}
