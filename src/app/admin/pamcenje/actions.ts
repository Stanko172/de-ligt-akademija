'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { learnFromFeedback } from '@/lib/learning';

export async function learnNow(): Promise<{ message: string }> {
  await requireAdmin();
  try {
    const r = await learnFromFeedback();
    revalidatePath('/admin/pamcenje');
    if (!r) return { message: 'AI nije dostupan.' };
    return { message: r.learned ? `Obrađeno ${r.learned} povratnih informacija. ${r.summary}` : r.summary };
  } catch (e) {
    return { message: `Nije uspjelo: ${e instanceof Error ? e.message : 'greška'}` };
  }
}

/** Admin odbacuje pravilo: više se ne koristi i AI ga ne smije ponovno dodati. */
export async function rejectRule(id: number) {
  const { supabase } = await requireAdmin();
  await supabase.from('ai_rules').update({ status: 'rejected' }).eq('id', id);
  revalidatePath('/admin/pamcenje');
}

export async function addRule(rule: string) {
  const { supabase } = await requireAdmin();
  const text = rule.trim().slice(0, 300);
  if (text) await supabase.from('ai_rules').insert({ rule: text });
  revalidatePath('/admin/pamcenje');
}
