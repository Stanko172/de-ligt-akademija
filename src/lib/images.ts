import 'server-only';
import sharp from 'sharp';
import { askJson, MODELS } from './ai';
import { createAdminClient } from './supabase/admin';

type Box = { x: number; y: number; w: number; h: number };

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['shows', 'gives_away', 'boxes', 'note'],
  properties: {
    shows: { type: 'string', enum: ['grb_kluba', 'samo_natpis', 'grb_grada_ili_drzave', 'stadion', 'drugo'], description: 'što je na slici: grb/logo nogometnog kluba sa simbolom, logo koji je samo natpis/slova, grb grada ili države, stadion, ili nešto drugo' },
    gives_away: { type: 'boolean', description: 'true ako se na slici može pročitati ime/kratica kluba, grada ili stadiona (ili drugi tekst koji otkriva odgovor)' },
    boxes: {
      type: 'array',
      description: 'pravokutnici oko SVAKOG takvog teksta, u udjelima slike 0–1 (x,y = gornji lijevi kut)',
      items: { type: 'object', additionalProperties: false, required: ['x', 'y', 'w', 'h'], properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } } },
    },
    note: { type: 'string' },
  },
};

async function look(image: { base64: string; media: 'image/png' }, answer: string) {
  return askJson<{ shows: string; gives_away: boolean; boxes: Box[]; note: string }>({
    model: MODELS.extract,
    system: 'Pregledavaš sliku za nogometni kviz. Pitanje traži odgovor koji ne smije biti napisan na slici.',
    schema: SCHEMA,
    maxTokens: 2000,
    content: [
      { type: 'image', source: { type: 'base64', media_type: image.media, data: image.base64 } },
      { type: 'text', text: `Odgovor na pitanje je: „${answer}”. Piše li na slici to ime, njegov dio ili kratica (npr. slova u grbu, natpis na stadionu)? Ako da, označi sve takve natpise.` },
    ],
  });
}

/**
 * Slika za pitanje ne smije otkriti odgovor: ako se na njoj čita ime kluba/grada (npr. u grbu), zacrni taj tekst
 * i spremi novu sliku u Supabase Storage. Vraća URL (izvorni ili zacrnjeni) ili null ako se tekst ne da sakriti.
 */
export async function hideAnswerInImage(url: string, answer: string, key: string, expect?: 'grb' | 'stadion'): Promise<{ url: string; masked: boolean } | { rejected: string }> {
  // sliku dohvatimo sami (Wikimedia) i AI-ju je šaljemo kao PNG
  const res = await fetch(url, { headers: { 'user-agent': 'DeLigtAkademija/1.0 (https://de-ligt-akademija.vercel.app)' }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) return { rejected: `slika HTTP ${res.status}` };
  const base = await sharp(Buffer.from(await res.arrayBuffer())).flatten({ background: '#ffffff' }).resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  const first = await look({ base64: base.toString('base64'), media: 'image/png' }, answer);
  // slika mora biti ono što pitanje traži: grb kluba (ne grb grada, ne logo koji je samo natpis) ili stadion
  if (expect === 'grb' && first.shows !== 'grb_kluba') return { rejected: first.shows === 'samo_natpis' ? 'logo je samo natpis' : first.shows === 'grb_grada_ili_drzave' ? 'to je grb grada, ne kluba' : 'nije grb kluba' };
  if (expect === 'stadion' && first.shows !== 'stadion') return { rejected: 'nije slika stadiona' };
  if (!first.gives_away) return { url, masked: false };
  if (!first.boxes.length) return { rejected: 'na slici se čita odgovor' };

  const { width = 0, height = 0 } = await sharp(base).metadata();
  if (!width || !height) return { rejected: 'slika se ne da obraditi' };
  // zacrni natpise; ako se ime i dalje čita, dodaj nove pravokutnike (s većim rubom) i probaj opet – najviše 3 puta
  let boxes = first.boxes;
  let out: Buffer | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const pad = 0.02 + attempt * 0.02;
    const rects = boxes.map((b) => {
      const x = Math.max(0, Math.floor((b.x - pad) * width));
      const y = Math.max(0, Math.floor((b.y - pad) * height));
      const w = Math.min(width - x, Math.ceil((b.w + 2 * pad) * width));
      const h = Math.min(height - y, Math.ceil((b.h + 2 * pad) * height));
      return { x, y, w: Math.max(1, w), h: Math.max(1, h) };
    });
    // ako bi crno pokrilo više od trećine slike, od grba ne ostaje dovoljno – odustani
    const covered = rects.reduce((a, r) => a + r.w * r.h, 0) / (width * height);
    if (covered > 0.33) return { rejected: 'ime zauzima previše slike' };
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${Math.round(Math.min(r.w, r.h) * 0.15)}" fill="#111"/>`).join('')}</svg>`;
    out = await sharp(base).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).png().toBuffer();
    const check = await look({ base64: out.toString('base64'), media: 'image/png' }, answer);
    if (!check.gives_away) break;
    if (attempt === 2 || !check.boxes.length) return { rejected: 'ime se i dalje čita' };
    boxes = [...boxes, ...check.boxes];
  }
  if (!out) return { rejected: 'slika se ne da obraditi' };

  const path = `${key}-${Date.now()}.png`;
  const { error } = await createAdminClient().storage.from('slike').upload(path, out, { contentType: 'image/png', upsert: true });
  if (error) return { rejected: 'spremanje slike nije uspjelo' };
  const { data } = createAdminClient().storage.from('slike').getPublicUrl(path);
  return { url: data.publicUrl, masked: true };
}
