import 'server-only';

const UA = { 'user-agent': 'DeLigtAkademija/1.0 (https://de-ligt-akademija.vercel.app; kviz trening)', 'api-user-agent': 'DeLigtAkademija/1.0' };

async function api(params: Record<string, string>) {
  const url = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
  return res.json();
}

/** Očisti wikitekst jedne vrijednosti iz infoboxa: [[A|B]] → B, bez referenci i predložaka. */
function clean(v: string) {
  return v
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[\s\S]*?<\/ref>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\{\{0\}\}/g, '')
    .replace(/\{\{(?:nowrap|small|nobold)\|([^{}]*)\}\}/gi, '$1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function field(text: string, name: string) {
  const m = text.match(new RegExp(`\\|\\s*${name}\\s*=([^\\n]*)`));
  return m ? clean(m[1]) : '';
}

export type CareerRow = { years: string; club: string; apps: string; goals: string; loan: boolean };

/** Pronađi članak o igraču (izravno ili pretragom). */
async function findTitle(name: string): Promise<string | null> {
  const j = await api({ action: 'query', list: 'search', srsearch: `${name} footballer`, srlimit: '1' });
  return j.query?.search?.[0]?.title ?? null;
}

/**
 * Karijera igrača iz infoboxa na engleskoj Wikipediji (godine, klub, nastupi, golovi; reprezentacija i mlade selekcije).
 * Točne brojke bez trošenja AI tokena. null ako članak ili infobox nema podatke.
 */
export async function wikiCareer(name: string): Promise<{ title: string; clubs: CareerRow[]; national: CareerRow[] } | null> {
  for (const title of [name, await findTitle(name)]) {
    if (!title) continue;
    const j = await api({ action: 'parse', page: title, prop: 'wikitext', section: '0', redirects: '1' });
    const text: string = j.parse?.wikitext ?? '';
    if (!/\{\{\s*Infobox football biography/i.test(text)) continue;
    const rows = (prefix: '' | 'national') => {
      const out: CareerRow[] = [];
      for (let i = 1; i <= 40; i++) {
        const club = field(text, prefix ? `nationalteam${i}` : `clubs${i}`);
        if (!club) {
          if (i > 1) break;
          continue;
        }
        const years = field(text, `${prefix}years${i}`).replace(/\s/g, '');
        const apps = field(text, `${prefix}caps${i}`) || '–';
        const goals = field(text, `${prefix}goals${i}`).replace(/[()]/g, '') || '–';
        const loan = /^→/.test(club) || /\(loan\)/i.test(club);
        out.push({ years, club: club.replace(/^→\s*/, '').replace(/\s*\(loan\)/i, '').trim(), apps, goals, loan });
      }
      return out;
    };
    const clubs = rows('');
    if (clubs.length >= 3) return { title: j.parse?.title ?? title, clubs, national: rows('national') };
  }
  return null;
}

/** Tekst pitanja u obliku koji trening prikazuje kao tablicu (kao infobox). */
export function careerPrompt(c: { clubs: CareerRow[]; national: CareerRow[] }) {
  const line = (r: CareerRow) => `${r.years} ${r.loan ? '→ ' : ''}${r.club}${r.loan ? ' (pos.)' : ''} ${r.apps} (${r.goals})`;
  return ['Karijera:', ...c.clubs.map(line), ...(c.national.length ? ['Reprezentacija:', ...c.national.map(line)] : [])].join('\n');
}
