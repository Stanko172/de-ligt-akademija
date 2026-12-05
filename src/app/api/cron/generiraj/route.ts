import { NextResponse } from 'next/server';
import { runGeneration, startRun } from '@/lib/generate';

// Istraživanje weba i formiranje pitanja traje; Vercel dopušta do 300 s
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/** Vercel Cron svako jutro zove ovu adresu s tajnim ključem (CRON_SECRET). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Nije dopušteno' }, { status: 401 });
  }
  const id = await startRun('cron');
  if (!id) return NextResponse.json({ status: 'already-running' });
  const r = await runGeneration(id);
  return NextResponse.json({ status: r.status, active: r.active, draft: r.draft });
}
