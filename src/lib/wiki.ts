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
  // vrijednost ide do sljedećeg "|" na vrhu; [[a|b]] i {{x|{{y}}}} (i ugniježđeni) čita u cijelosti
  const src = text.replace(/<!--[\s\S]*?-->/g, '');
  const m = new RegExp(`\\|\\s*${name}\\s*=`).exec(src);
  if (!m) return '';
  let i = m.index + m[0].length;
  let depth = 0;
  let out = '';
  while (i < src.length) {
    const two = src.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; out += two; i += 2; continue; }
    if (two === '}}' || two === ']]') {
      if (depth === 0) break; // kraj infoboxa
      depth--; out += two; i += 2; continue;
    }
    if (src[i] === '|' && depth === 0) break;
    out += src[i++];
  }
  return out.trim();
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

export type CareerRow = { years: string; club: string; apps: string; goals: string; loan: boolean; link?: string };

/** Pronađi članak o igraču (izravno ili pretragom). */
async function findTitle(name: string): Promise<string | null> {
  const j = await api({ action: 'query', list: 'search', srsearch: `${name} footballer`, srlimit: '1' });
  return j.query?.search?.[0]?.title ?? null;
}

export type WikiProfile = { title: string; clubs: CareerRow[]; national: CareerRow[]; position: string; honours: string[] };

async function parseInfobox(title: string, minClubs: number) {
  const j = await api({ action: 'parse', page: title, prop: 'wikitext', section: '0', redirects: '1' });
  const text: string = j.parse?.wikitext ?? '';
  if (!/\{\{\s*Infobox football biography/i.test(text)) return null;
  // reprezentacija: polja su "national_team1" (novije) ili "nationalteam1" (starije)
  const np = /\|\s*national_team1\s*=/.test(text) ? 'national_' : 'national';
  const rows = async (prefix: '' | 'national_' | 'national') => {
    const out: CareerRow[] = [];
    const raw: string[] = [];
    const idx: number[] = [];
    // ne staje na prvoj praznini – neki članci preskoče broj (team1, team3…)
    for (let n = 1; n <= 40; n++) {
      const v = rawField(text, prefix ? `${prefix}team${n}` : `clubs${n}`).replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>/g, '').trim();
      if (!v) continue;
      raw.push(v);
      idx.push(n);
    }
    const names = await expand(raw);
    for (let k = 0; k < raw.length; k++) {
      const i = idx[k];
      const club = names[k];
      if (!club) continue;
      const years = field(text, `${prefix}years${i}`).replace(/\s/g, '');
      const apps = field(text, `${prefix}caps${i}`) || '–';
      const goals = field(text, `${prefix}goals${i}`).replace(/[()]/g, '') || '–';
      const loan = /^→/.test(club) || /\(loan\)/i.test(club);
      // naslov članka o klubu iz poveznice [[Naslov|prikaz]] – jednoznačan (isti kao na Wikidati)
      const link = raw[k].match(/\[\[([^\]|#]+)/)?.[1]?.trim();
      out.push({ years, club: club.replace(/^→\s*/, '').replace(/\s*\(loan\)/i, '').trim(), apps, goals, loan, link });
    }
    return out;
  };
  const clubs = await rows('');
  if (clubs.length < minClubs) return null;
  return { title: (j.parse?.title as string) ?? title, clubs, national: await rows(np), position: field(text, 'position') };
}

/** Odlikovanja iz odjeljka „Honours” (samo osvojeno; drugo i treće mjesto se izbacuje kasnije). */
async function honoursLines(title: string): Promise<string[]> {
  const j = await api({ action: 'parse', page: title, prop: 'sections', redirects: '1' });
  const sec = (j.parse?.sections ?? []).find((x: { line: string }) => /^honou?rs/i.test(String(x.line).replace(/<[^>]+>/g, '')));
  if (!sec) return [];
  const t = await api({ action: 'parse', page: title, prop: 'wikitext', section: String(sec.index), redirects: '1' });
  // izvori (<ref>…</ref>) se znaju protegnuti kroz više redaka – makni ih prije dijeljenja na retke
  let secSkip = false;
  let subSkip = false;
  return String(t.parse?.wikitext ?? '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '')
    .split('\n')
    .filter((l) => {
      // samo igrački trofeji: preskoči odjeljke za trenera/izbornika/pomoćnika (npr. Samuel – SP 2022 kao pomoćni trener)
      const coachRe = /manag|coach|assistant|staff|head of|director/i;
      const h = l.match(/^=+\s*(.*?)\s*=+\s*$/);
      if (h) { secSkip = coachRe.test(h[1]); subSkip = false; return false; }
      const sub = l.match(/^;\s*(.*)$/) ?? l.match(/^'''([^']+)'''\s*$/);
      if (sub) { subSkip = coachRe.test(sub[1]); return false; }
      return /^\*/.test(l) && !secSkip && !subSkip;
    })
    .map((l) => clean(l.replace(/^\*+/, '')));
}

/** Cijeli profil igrača s engleske Wikipedije (infobox + odlikovanja). minClubs = koliko klubova najmanje. */
export async function wikiProfile(name: string, minClubs = 1): Promise<WikiProfile | null> {
  for (const title of [name, await findTitle(name)]) {
    if (!title) continue;
    const p = await parseInfobox(title, minClubs);
    if (p) return { ...p, honours: await honoursLines(p.title).catch(() => []) };
  }
  return null;
}

/**
 * Karijera igrača iz infoboxa na engleskoj Wikipediji (godine, klub, nastupi, golovi; reprezentacija i mlade selekcije).
 * Točne brojke bez trošenja AI tokena. null ako članak ili infobox nema podatke.
 */
export async function wikiCareer(name: string): Promise<{ title: string; clubs: CareerRow[]; national: CareerRow[] } | null> {
  for (const title of [name, await findTitle(name)]) {
    if (!title) continue;
    const p = await parseInfobox(title, 3);
    if (p) return { title: p.title, clubs: p.clubs, national: p.national };
  }
  return null;
}

/** Timovi igrača s Wikidate (svojstvo P54 „član momčadi”), engleski nazivi. Druga, neovisna provjera. */
export async function wikidataTeams(enTitle: string): Promise<string[] | null> {
  const wd = async (params: Record<string, string>) => {
    const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', ...params })}`;
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}`);
    return res.json();
  };
  const e = await wd({ action: 'wbgetentities', sites: 'enwiki', titles: enTitle, props: 'claims' });
  const ent = Object.values(e.entities ?? {})[0] as { claims?: Record<string, { mainsnak?: { datavalue?: { value?: { id?: string } } } }[]> } | undefined;
  const ids = [...new Set((ent?.claims?.P54 ?? []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean) as string[])];
  if (!ids.length) return null;
  const out: string[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const l = await wd({ action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels|sitelinks', languages: 'en', sitefilter: 'enwiki' });
    for (const id of ids.slice(i, i + 50)) {
      const x = l.entities?.[id];
      // engleski naslov članka je isti oblik kao u infoboxu ("Real Madrid CF" → članak), naziv je rezerva
      out.push(String(x?.sitelinks?.enwiki?.title ?? x?.labels?.en?.value ?? ''));
    }
  }
  return out.filter(Boolean);
}

/** Tekst pitanja u obliku koji trening prikazuje kao tablicu (kao infobox). */
export function careerPrompt(c: { clubs: CareerRow[]; national: CareerRow[] }) {
  const line = (r: CareerRow) => `${r.years} ${r.loan ? '→ ' : ''}${r.club}${r.loan ? ' (pos.)' : ''} ${r.apps} (${r.goals})`;
  return ['Karijera:', ...c.clubs.map(line), ...(c.national.length ? ['Reprezentacija:', ...c.national.map(line)] : [])].join('\n');
}
