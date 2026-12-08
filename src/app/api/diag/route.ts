import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/** Dijagnostika brzine (samo admin): koliko traju osnovni koraci na serveru. */
export async function GET() {
  const t: Record<string, number> = {};
  const lap = async <T,>(k: string, f: () => PromiseLike<T>) => { const s = performance.now(); const r = await f(); t[k] = Math.round(performance.now() - s); return r; };
  const sb = await createClient();
  const claims = await lap('getClaims', () => sb.auth.getClaims());
  const sub = claims.data?.claims?.sub;
  const alg = (claims.data?.header as { alg?: string } | undefined)?.alg;
  if (!sub) return NextResponse.json({ error: 'prijava' }, { status: 401 });
  const prof = await lap('profil (RLS klijent)', () => sb.from('profiles').select('role').eq('id', sub).single());
  if (prof.data?.role !== 'admin') return NextResponse.json({ error: 'samo admin' }, { status: 403 });
  const admin = createAdminClient();
  await lap('upit 1 (admin klijent, hladno)', () => admin.from('teams').select('id').limit(1));
  await lap('upit 2 (admin klijent, toplo)', () => admin.from('teams').select('id').limit(1));
  await lap('5 upita paralelno', () => Promise.all([1, 2, 3, 4, 5].map(() => admin.from('teams').select('id').limit(1))));
  await lap('5 upita redom', async () => { for (let i = 0; i < 5; i++) await admin.from('teams').select('id').limit(1); });
  return NextResponse.json({ alg, region: process.env.VERCEL_REGION, t });
}
