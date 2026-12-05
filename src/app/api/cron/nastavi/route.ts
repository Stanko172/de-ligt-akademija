import { NextResponse } from 'next/server';
import { resumeIfStalled } from '@/lib/generate';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Ponedjeljkom ujutro nekoliko puta provjeri je li tjedni krug zapeo između koraka i nastavi ga (kad nitko nema otvoren admin). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Nije dopušteno' }, { status: 401 });
  }
  const { data } = await createAdminClient().from('generation_runs').select('id').eq('status', 'running');
  const resumed: number[] = [];
  for (const r of data ?? []) if (await resumeIfStalled(r.id, new URL(req.url).origin)) resumed.push(r.id);
  return NextResponse.json({ running: (data ?? []).map((r) => r.id), resumed });
}
