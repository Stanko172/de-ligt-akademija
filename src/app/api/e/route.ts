import { NextResponse } from 'next/server';
import { getMyId } from '@/lib/auth';
import { sanitizeEvents } from '@/lib/analytics';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Prima događaje iz preglednika (posjete stranicama, sesija, greške) i sprema ih u app_events. */
export async function POST(req: Request) {
  let body: { session?: unknown; events?: unknown };
  try {
    const text = await req.text();
    if (text.length > 20_000) return new NextResponse(null, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const events = sanitizeEvents(body.events);
  if (!events.length) return new NextResponse(null, { status: 204 });
  const session = typeof body.session === 'string' ? body.session.slice(0, 40) : null;
  const userId = await getMyId().catch(() => null);
  const admin = createAdminClient();
  let teamId: number | null = null;
  if (userId) {
    const { data } = await admin.from('profiles').select('team_id').eq('id', userId).maybeSingle();
    teamId = (data?.team_id as number | null) ?? null;
  }
  await admin.from('app_events').insert(events.map((e) => ({ user_id: userId, team_id: teamId, session, name: e.name, path: e.path ?? null, props: e.props ?? null })));
  return new NextResponse(null, { status: 204 });
}
