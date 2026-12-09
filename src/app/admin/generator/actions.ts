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
export async function generateNow(topic?: string, opts: { prompt?: string; formats?: string[]; count?: number } = {}): Promise<{ id: number | null }> {
  await requireAdmin();
  const id = await startRun('manual', topic || undefined, { prompt: opts.prompt?.slice(0, 2000), formats: opts.formats, count: opts.count });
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


/** Uključi/isključi automatsko tjedno pokretanje generatora. */
export async function toggleAutoGenerate(on: boolean) {
  await requireAdmin();
  const { setAutoGenerate } = await import('@/lib/settings');
  await setAutoGenerate(on);
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/admin/generator');
  return on;
}

/**
 * Ručno dodani grbovi („Čiji je ovo grb?”) čekaju kao skice bez slike: za svaki uzmi slobodnu sliku s Wikipedije/Commonsa,
 * zacrni ime kluba na njoj i objavi pitanje. Ako se ime ne da sakriti, pitanje ostaje skica s razlogom u bilješci.
 */
export async function processPendingBadges(): Promise<{ done: number; failed: string[] }> {
  const { wikiImage } = await import('@/lib/generate');
  const { hideAnswerInImage } = await import('@/lib/images');
  const { createAdminClient } = await import('@/lib/supabase/admin');
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin
    .from('questions')
    .select('id, answer, source_url')
    .eq('format', 'Slika')
    .eq('status', 'draft')
    .is('image_url', null)
    .like('source_url', 'https://en.wikipedia.org/wiki/%')
    .limit(15);
  const failed: string[] = [];
  let done = 0;
  await Promise.all(
    (data ?? []).map(async (q: { id: number; answer: string; source_url: string }) => {
      const title = decodeURIComponent(q.source_url.split('/wiki/')[1] ?? '').replace(/_/g, ' ');
      const why: string[] = [];
      const r = await wikiImage(title);
      // moderni grbovi na Wikipediji uglavnom nisu slobodne licence – za ručno odabrane klubove uzmi i glavnu sliku članka
      const any = await articleImage(title);
      const urls = [...('urls' in r ? r.urls : []), ...(any && !('urls' in r && r.urls.includes(any)) ? [any] : [])];
      if (!('urls' in r)) why.push(r.why);
      if (urls.length) {
        for (const [c, url] of urls.entries()) {
          try {
            const h = await hideAnswerInImage(url, q.answer, `grb-${q.id}-${c}`, 'grb');
            if ('rejected' in h) {
              why.push(h.rejected);
              continue;
            }
            // slika je AI obrađena (zacrnjeno ime) – pitanje ostaje nacrt dok ga admin ne pregleda i pusti u trening
            await admin.from('questions').update({ image_url: h.url }).eq('id', q.id);
            done++;
            return;
          } catch (e) {
            why.push(e instanceof Error ? e.message : 'greška');
          }
        }
      }
      failed.push(`${q.answer}: ${[...new Set(why)].join(' · ')}`);
    }),
  );
  return { done, failed };
}

/** Glavna slika članka na engleskoj Wikipediji (bilo koja licenca), u najvećoj dostupnoj veličini do 1200 px. */
async function articleImage(title: string): Promise<string | null> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=1200&pilicense=any&titles=${encodeURIComponent(title)}`;
    const res = await fetch(url, { headers: { 'user-agent': 'DeLigtAkademija/1.0 (https://de-ligt-akademija.vercel.app; kviz trening)' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const j = (await res.json()) as { query?: { pages?: { thumbnail?: { source?: string } }[] } };
    return j.query?.pages?.[0]?.thumbnail?.source?.split('?')[0] ?? null;
  } catch {
    return null;
  }
}
