'use server';

import { after } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { runGeneration, startRun } from '@/lib/generate';

export type RunView = {
  id: number;
  trigger: string;
  status: 'running' | 'done' | 'failed' | 'cancelled';
  started_at: string;
  finished_at: string | null;
  added_active: number;
  added_draft: number;
  log: string | null;
  cancel_requested: boolean;
};

/** Pokreni generator u pozadini: odgovor stiže odmah, a posao teče i kad zatvoriš stranicu. */
export async function generateNow(): Promise<{ id: number | null }> {
  await requireAdmin();
  const id = await startRun('manual');
  if (id) after(() => runGeneration(id));
  return { id };
}

export async function getRun(id: number): Promise<RunView | null> {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('generation_runs').select('*').eq('id', id).single<RunView>();
  return data;
}

export async function stopRun(id: number) {
  const { supabase } = await requireAdmin();
  await supabase.from('generation_runs').update({ cancel_requested: true }).eq('id', id).eq('status', 'running');
}
