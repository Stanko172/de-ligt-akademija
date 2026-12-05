import { after, NextResponse } from 'next/server';
import { kickStage, runStage } from '@/lib/generate';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/** Jedan korak generatora. Odgovara odmah, radi u pozadini, pa na kraju pozove sljedeći korak. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Nije dopušteno' }, { status: 401 });
  }
  const { runId } = (await req.json()) as { runId: number };
  const origin = new URL(req.url).origin;
  after(async () => {
    try {
      const more = await runStage(runId);
      if (more) await kickStage(origin, runId);
    } catch (e) {
      // ako se sljedeći korak ne pokrene, admin stranica ga nastavi (resumeIfStalled)
      console.error('Generator korak', runId, e);
    }
  });
  return NextResponse.json({ ok: true }, { status: 202 });
}
