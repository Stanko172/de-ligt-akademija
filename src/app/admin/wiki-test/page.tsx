import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function WikiTest({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireAdmin();
  const { p = 'Nwankwo Kanu' } = await searchParams;
  const url = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', action: 'parse', page: p, prop: 'wikitext', section: '0', redirects: '1' })}`;
  const res = await fetch(url, { headers: { 'user-agent': 'DeLigtAkademija/1.0 (https://de-ligt-akademija.vercel.app)' } });
  const j = await res.json();
  const text: string = j.parse?.wikitext ?? JSON.stringify(j).slice(0, 2000);
  const lines = text.split('\n').filter((l) => /national|caps|clubs|years/i.test(l)).join('\n');
  const img = await fetch(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', action: 'query', prop: 'pageimages', piprop: 'thumbnail|name', pithumbsize: '1200', pilicense: 'free', titles: 'La Bombonera', redirects: '1' })}`, { headers: { 'user-agent': 'DeLigtAkademija/1.0' } }).then((r) => r.text());
  return <pre className="whitespace-pre-wrap text-[12px]">{lines}{'\n\n'}{img}</pre>;
}
