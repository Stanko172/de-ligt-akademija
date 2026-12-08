import { ImageResponse } from 'next/og';
import { duelByCode, duelPlays } from '@/lib/duels';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

async function font() {
  try {
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&subset=latin-ext', { headers: { 'user-agent': 'Mozilla/5.0 (compatible)' } })).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

/** Pregled linka izazova (WhatsApp, Instagram): tko izaziva i s koliko. */
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get('c') ?? '';
  const d = await duelByCode(code);
  if (!d) return new Response('Nema', { status: 404 });
  const [{ data: who }, plays, f] = await Promise.all([
    createAdminClient().from('profiles').select('display_name').eq('id', d.challenger).single(),
    duelPlays(d.id),
    font(),
  ]);
  const ch = plays.find((p) => p.user_id === d.challenger);
  const game = d.kind === 'penali' ? 'PENALI' : '60 SEKUNDI';
  const score = ch?.finished_at ? `${ch.score}${d.kind === 'penali' ? '/5' : ' točnih'}` : null;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '70px 80px', background: '#121215', color: '#F2F2F4', fontFamily: 'D' }}>
        <div style={{ display: 'flex', alignSelf: 'flex-start', padding: '10px 28px', borderRadius: 14, background: '#D02F3C', fontSize: 34, letterSpacing: 2 }}>{game}</div>
        <div style={{ display: 'flex', marginTop: 34, fontSize: 84, lineHeight: 1.05 }}>{who?.display_name ?? 'Netko'} te izaziva!</div>
        <div style={{ display: 'flex', marginTop: 26, fontSize: 44, color: '#B8B8C0' }}>{score ? `Ima ${score}. Možeš li bolje?` : 'Nogometni kviz dvoboj. Prihvaćaš?'}</div>
        <div style={{ display: 'flex', marginTop: 'auto', fontSize: 30, color: '#8A8A94' }}>De Ligt Akademija</div>
      </div>
    ),
    { width: 1200, height: 630, fonts: f ? [{ name: 'D', data: f, weight: 700 }] : undefined },
  );
}
