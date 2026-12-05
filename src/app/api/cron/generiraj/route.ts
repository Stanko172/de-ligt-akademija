import { NextResponse } from 'next/server';
import { kickStage, startRun } from '@/lib/generate';

export const dynamic = 'force-dynamic';

/** Vercel Cron svakog ponedjeljka u 5:00 zove ovu adresu s tajnim ključem (CRON_SECRET) i pokreće prvi korak generatora. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Nije dopušteno' }, { status: 401 });
  }
  const id = await startRun('cron');
  if (!id) return NextResponse.json({ status: 'already-running' });
  await kickStage(new URL(req.url).origin, id);
  return NextResponse.json({ status: 'started', id });
}
