'use server';

import { requireMember } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export type FeedbackState = { ok?: boolean; error?: string } | undefined;

/** Dojam testera: ocjena 1–5 i/ili komentar. Najviše 10 dnevno po osobi. */
export async function sendFeedback(_: FeedbackState, form: FormData): Promise<FeedbackState> {
  const me = await requireMember();
  const ratingRaw = Number(form.get('rating'));
  const rating = Number.isInteger(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5 ? ratingRaw : null;
  const message = String(form.get('message') ?? '').trim().slice(0, 2000);
  const from = String(form.get('from') ?? '').slice(0, 120) || null;
  if (!rating && !message) return { error: 'Odaberi ocjenu ili napiši nešto.' };
  const admin = createAdminClient();
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from('feedback').select('id', { count: 'exact', head: true }).eq('user_id', me.user.id).gte('created_at', since);
  if ((count ?? 0) >= 10) return { error: 'Danas si već poslao puno dojmova – hvala! Probaj sutra.' };
  const { error } = await admin.from('feedback').insert({ user_id: me.user.id, team_id: me.profile.team_id, rating, message: message || null, path: from });
  if (error) return { error: 'Nije se spremilo. Probaj ponovno.' };
  return { ok: true };
}
