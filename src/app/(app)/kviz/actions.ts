'use server';

import { revalidatePath } from 'next/cache';
import { getMe } from '@/lib/auth';

export async function setRsvp(quizId: number, status: 'dolazim' | 'mozda' | 'ne', reason?: string) {
  const me = await getMe();
  if (!me) throw new Error('Nisi prijavljen');
  const { error } = await me.supabase.from('rsvps').upsert({
    quiz_id: quizId,
    user_id: me.user.id,
    status,
    reason: status === 'dolazim' ? null : reason?.trim() || null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  revalidatePath('/kviz');
  revalidatePath('/');
}
