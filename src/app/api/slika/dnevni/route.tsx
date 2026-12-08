import { ImageResponse } from 'next/og';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

const COLORS = { correct: '#2FBF71', partial: '#E8A33D', wrong: '#D02F3C' } as const;

/** Font s hrvatskim slovima (č, ć, š, ž, đ) – dohvati s Google Fonts; bez njega radi zadani. */
async function font(family: string, weight: number) {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&subset=latin-ext`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible)' } })).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
    if (!url) return null;
    return await (await fetch(url)).arrayBuffer();
  } catch {
    return null;
  }
}

/** Slika rezultata dnevnog kviza za Instagram/WhatsApp story (1080×1920). */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const u = searchParams.get('u') ?? '';
  const d = searchParams.get('d') ?? '';
  if (!/^[0-9a-f-]{36}$/.test(u) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Response('Krivi parametri', { status: 400 });
  const admin = createAdminClient();
  const [{ data: play }, { data: person }] = await Promise.all([
    admin.from('daily_plays').select('score,correct,answers,finished_at,team_id').eq('day', d).eq('user_id', u).maybeSingle(),
    admin.from('profiles').select('display_name').eq('id', u).maybeSingle(),
  ]);
  if (!play?.finished_at) return new Response('Kviz još nije odigran', { status: 404 });
  const { data: team } = play.team_id ? await admin.from('teams').select('name').eq('id', play.team_id).maybeSingle() : { data: null };
  const answers = (play.answers ?? []) as { verdict: keyof typeof COLORS }[];
  const date = new Date(d + 'T12:00:00Z').toLocaleDateString('hr-HR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const [bold, regular] = await Promise.all([font('Space+Grotesk', 700), font('Inter', 500)]);
  const fonts = [bold && { name: 'Display', data: bold, weight: 700 as const }, regular && { name: 'Body', data: regular, weight: 500 as const }].filter(Boolean) as { name: string; data: ArrayBuffer; weight: 700 | 500 }[];

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', padding: '140px 90px', background: 'linear-gradient(180deg, #17171B 0%, #0E0E11 100%)', color: '#F2F2F4', fontFamily: 'Body' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          <div style={{ display: 'flex', gap: 14 }}>
            <div style={{ display: 'flex', padding: '14px 26px', borderRadius: 18, background: '#3A3A42', fontSize: 40, fontFamily: 'Display', fontWeight: 700 }}>Ctrl</div>
            <div style={{ display: 'flex', padding: '14px 26px', borderRadius: 18, background: '#3A3A42', fontSize: 40, fontFamily: 'Display', fontWeight: 700 }}>Alt</div>
          </div>
          <div style={{ display: 'flex', padding: '16px 60px', borderRadius: 18, background: '#D02F3C', fontSize: 46, fontFamily: 'Display', fontWeight: 700, letterSpacing: 2 }}>DE LIGT</div>
          <div style={{ display: 'flex', marginTop: 30, fontSize: 44, color: '#A9A9B2' }}>Dnevni kviz · {date}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 }}>
          <div style={{ display: 'flex', fontSize: 60, color: '#D6D6DC' }}>{person?.display_name ?? 'Igrač'}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 24 }}>
            <span style={{ fontSize: 300, fontFamily: 'Display', fontWeight: 700, lineHeight: 1 }}>{play.score}</span>
            <span style={{ fontSize: 64, color: '#A9A9B2' }}>bodova</span>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            {answers.map((a, i) => (
              <div key={i} style={{ width: 104, height: 104, borderRadius: 22, background: COLORS[a.verdict] ?? '#3A3A42' }} />
            ))}
          </div>
          <div style={{ display: 'flex', fontSize: 52, color: '#D6D6DC' }}>{play.correct}/{answers.length} točno</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          {team?.name && <div style={{ display: 'flex', fontSize: 46, color: '#F2F2F4' }}>Ekipa: {team.name}</div>}
          <div style={{ display: 'flex', fontSize: 40, color: '#A9A9B2' }}>Možeš li bolje? · de-ligt-akademija.vercel.app</div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: fonts.length ? fonts : undefined, headers: { 'cache-control': 'public, max-age=3600' } },
  );
}
