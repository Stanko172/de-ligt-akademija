'use server';

import { headers } from 'next/headers';
import { requireAdmin } from '@/lib/auth';
import { kickStage, resumeIfStalled, startRun } from '@/lib/generate';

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
export async function generateNow(topic?: string): Promise<{ id: number | null }> {
  await requireAdmin();
  const id = await startRun('manual', topic || undefined);
  if (id) {
    await kickStage(await origin(), id);
  }
  return { id };
}

async function origin() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? 'https';
  return `${proto}://${host}`;
}

export async function getRun(id: number): Promise<RunView | null> {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('generation_runs').select('*').eq('id', id).single<RunView>();
  // dok admin gleda: zaglavljeni korak se sam nastavi
  if (data?.status === 'running') {
    try {
      await resumeIfStalled(id, await origin());
    } catch (e) {
      console.error('Nastavak generatora nije uspio', e);
    }
  }
  return data;
}

export async function stopRun(id: number) {
  const { supabase } = await requireAdmin();
  await supabase.from('generation_runs').update({ cancel_requested: true }).eq('id', id).eq('status', 'running');
}

/** Jača provjera činjenica za sva pitanja jednog pokretanja: ispravi ili makni (stara verzija ostaje). */
export async function factCheckRunAction(runId: number) {
  await requireAdmin();
  const { factCheckRun } = await import('@/lib/factcheck');
  const r = await factCheckRun(runId);
  const { revalidatePath } = await import('next/cache');
  revalidatePath(`/admin/generator/${runId}`);
  return r;
}
