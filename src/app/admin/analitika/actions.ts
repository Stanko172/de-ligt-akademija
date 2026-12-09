'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

/** Označi dojmove kao pročitane (jedan ili sve). */
export async function markFeedbackSeen(id: number | null) {
  await requireAdmin();
  const q = createAdminClient().from('feedback').update({ seen_at: new Date().toISOString() }).is('seen_at', null);
  await (id === null ? q : q.eq('id', id));
  revalidatePath('/admin', 'layout');
}

/** Ekipa je demo (ne ulazi u analitiku) ili prava. */
export async function setTeamDemo(id: number, demo: boolean) {
  await requireAdmin();
  await createAdminClient().from('teams').update({ is_demo: demo }).eq('id', id);
  revalidatePath('/admin/analitika');
}
