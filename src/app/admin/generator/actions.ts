'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { runGeneration } from '@/lib/generate';

export async function generateNow() {
  await requireAdmin();
  const r = await runGeneration('manual');
  revalidatePath('/admin/generator');
  revalidatePath('/admin/pitanja');
  return { status: r.status, active: r.active, draft: r.draft, log: r.log.join('\n') };
}
