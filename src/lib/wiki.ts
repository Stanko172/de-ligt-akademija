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

function rawField(text: string, name: string) {
  // vrijednost ide do sljedećeg "|" ili kraja reda, ali [[a|b]] i {{x|y}} čita u cijelosti
  const m = text.match(new RegExp(`\\|\\s*${name}\\s*=((?:\\[\\[[^\\]]*\\]\\]|\\{\\{[^}]*\\}\\}|[^\\n|\\[{]|[\\[{](?![\\[{]))*)`));
  return m ? m[1].trim() : '';
}

function field(text: string, name: string) {
  return clean(rawField(text, name));
}

/** Predlošci kao {{fbu|21|CRO}} ili {{fb|NGA}} → "Croatia U21" / "Nigeria" (Wikipedija ih sama raspiše). */
async function expand(values: string[]): Promise<string[]> {
  if (!values.some((v) => v.includes('{{'))) return values.map(clean);
  const j = await api({ action: 'parse', text: values.map((v) => `<div>${v || '-'}</div>`).join('\n'), prop: 'text', contentmodel: 'wikitext', disablelimitreport: '1' });
  const html: string = j.parse?.text ?? '';
  const parts = [...html.matchAll(/<div>([\s\S]*?)<\/div>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&#160;|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim());
  return values.map((v, i) => (parts[i] && parts[i] !== '-' ? parts[i] : clean(v)));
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
    // reprezentacija: polja su "national_team1" (novije) ili "nationalteam1" (starije)
    const np = /\|\s*national_team1\s*=/.test(text) ? 'national_' : 'national';
    const rows = async (prefix: '' | 'national_' | 'national') => {
      const out: CareerRow[] = [];
      const raw: string[] = [];
      for (let i = 1; i <= 40; i++) {
        const v = rawField(text, prefix ? `${prefix}team${i}` : `clubs${i}`);
        if (!v) break;
        raw.push(v.replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>/g, ''));
      }
      const names = await expand(raw);
      for (let i = 1; i <= raw.length; i++) {
        const club = names[i - 1];
        if (!club) continue;
        const years = field(text, `${prefix}years${i}`).replace(/\s/g, '');
        const apps = field(text, `${prefix}caps${i}`) || '–';
        const goals = field(text, `${prefix}goals${i}`).replace(/[()]/g, '') || '–';
        const loan = /^→/.test(club) || /\(loan\)/i.test(club);
        out.push({ years, club: club.replace(/^→\s*/, '').replace(/\s*\(loan\)/i, '').trim(), apps, goals, loan });
      }
      return out;
    };
    const clubs = await rows('');
    if (clubs.length >= 3) return { title: j.parse?.title ?? title, clubs, national: await rows(np) };
  }
  return null;
}

/** Tekst pitanja u obliku koji trening prikazuje kao tablicu (kao infobox). */
export function careerPrompt(c: { clubs: CareerRow[]; national: CareerRow[] }) {
  const line = (r: CareerRow) => `${r.years} ${r.loan ? '→ ' : ''}${r.club}${r.loan ? ' (pos.)' : ''} ${r.apps} (${r.goals})`;
  return ['Karijera:', ...c.clubs.map(line), ...(c.national.length ? ['Reprezentacija:', ...c.national.map(line)] : [])].join('\n');
}
