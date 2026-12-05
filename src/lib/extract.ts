import 'server-only';
import JSZip from 'jszip';
import { askJson, MODELS } from './ai';
import { FORMATS, TOPICS } from './topics';
import { PROFILE } from './profile';

export type Slide = { n: number; text: string; notes: string; images: string[] };

function xmlText(xml: string) {
  // odlomci <a:p> → redovi, <a:t> → tekst
  return xml
    .split(/<\/a:p>/)
    .map((p) => [...p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => m[1]).join(''))
    .map((l) => l.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim())
    .filter(Boolean)
    .join('\n');
}

function resolve(base: string, target: string) {
  const parts = base.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

/** PPTX → tekst svakog slajda, bilješke i slike (kao bajtovi za upload). */
export async function parsePptx(buf: ArrayBuffer) {
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));

  // pravi redoslijed slajdova iz presentation.xml
  const order: string[] = [];
  const pres = await zip.file('ppt/presentation.xml')?.async('string');
  const presRels = await zip.file('ppt/_rels/presentation.xml.rels')?.async('string');
  if (pres && presRels) {
    const relMap = new Map([...presRels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map((m) => [m[1], 'ppt/' + m[2].replace(/^\//, '').replace(/^ppt\//, '')]));
    for (const m of pres.matchAll(/<p:sldId [^>]*r:id="([^"]+)"/g)) {
      const t = relMap.get(m[1]);
      if (t) order.push(t);
    }
  }
  const files = order.length ? order.filter((f) => zip.file(f)) : slideFiles;

  const slides: Slide[] = [];
  const media: { slide: number; path: string; data: Uint8Array; ext: string }[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const xml = await zip.file(f)!.async('string');
    const relsPath = f.replace('slides/', 'slides/_rels/') + '.rels';
    const rels = (await zip.file(relsPath)?.async('string')) ?? '';
    const relTargets = new Map([...rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map((m) => [m[1], resolve(f, m[2])]));
    let notes = '';
    const notesTarget = [...relTargets.values()].find((t) => t.includes('notesSlide'));
    if (notesTarget) {
      const nx = await zip.file(notesTarget)?.async('string');
      if (nx) notes = xmlText(nx).replace(/^\d+$/m, '').trim();
    }
    const images: string[] = [];
    for (const m of xml.matchAll(/r:embed="([^"]+)"/g)) {
      const t = relTargets.get(m[1]);
      if (!t || !/\.(png|jpe?g|gif|webp)$/i.test(t)) continue;
      const file = zip.file(t);
      if (!file) continue;
      const data = await file.async('uint8array');
      if (data.byteLength < 8_000 || data.byteLength > 3_000_000) continue; // preskoči ikone i ogromne slike
      media.push({ slide: i + 1, path: t, data, ext: t.split('.').pop()!.toLowerCase() });
      images.push(t);
    }
    slides.push({ n: i + 1, text: xmlText(xml), notes, images });
  }
  return { slides, media };
}

export function countPdfPages(buf: ArrayBuffer) {
  const s = new TextDecoder('latin1').decode(new Uint8Array(buf));
  return Math.max(1, (s.match(/\/Type\s*\/Page[^s]/g) ?? []).length);
}

export type ExtractedQuestion = {
  slide: number;
  prompt: string;
  answer: string;
  accepted: string[];
  explanation: string;
  format: (typeof FORMATS)[number];
  options: string[];
  correct_option: number;
  list_items: { answer: string; accepted: string[] }[];
  revealed_item: string;
  needs_full_name: boolean;
  topics: (typeof TOPICS)[number][];
  trick: string;
  difficulty: number;
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['slide', 'prompt', 'answer', 'accepted', 'explanation', 'format', 'options', 'correct_option', 'list_items', 'revealed_item', 'needs_full_name', 'topics', 'trick', 'difficulty'],
        properties: {
          slide: { type: 'integer', description: 'broj slajda/stranice na kojem je PITANJE' },
          prompt: { type: 'string' },
          answer: { type: 'string', description: 'kratak točan odgovor kako se prikazuje' },
          accepted: { type: 'array', items: { type: 'string' }, description: 'druge prihvatljive varijante (nadimci, skraćeni nazivi, bez kvačica, samo prezime ako je dvosmisleno)' },
          explanation: { type: 'string', description: 'kratko objašnjenje/kontekst nakon odgovora; prazno ako nema' },
          format: { type: 'string', enum: [...FORMATS] },
          options: { type: 'array', items: { type: 'string' }, description: 'za ABC: ["A) …", "B) …"]; inače prazno' },
          correct_option: { type: 'integer', description: 'indeks točne opcije od 0; -1 ako nije ABC' },
          list_items: {
            type: 'array',
            description: 'za Nabrajanje/Damoklov mač: sve stavke; inače prazno',
            items: { type: 'object', additionalProperties: false, required: ['answer', 'accepted'], properties: { answer: { type: 'string' }, accepted: { type: 'array', items: { type: 'string' } } } },
          },
          revealed_item: { type: 'string', description: 'za Damoklov mač: stavka koja je otkrivena; inače prazno' },
          needs_full_name: { type: 'boolean' },
          topics: { type: 'array', items: { type: 'string', enum: [...TOPICS] } },
          trick: { type: 'string', description: 'kratko: koji je trik/veza u pitanju' },
          difficulty: { type: 'integer', description: '1 (lako) – 5 (teško)' },
        },
      },
    },
  },
};

const SYSTEM = `Izvlačiš pitanja iz prezentacije s pub kviza o nogometu (ekipa iz Ljubuškog, kvizovi na hrvatskom).
Prezentacija obično ima slajdove s pitanjima, a odgovori su na zasebnim slajdovima (često na kraju runde) ili u bilješkama.
Upari svako pitanje s odgovorom. Ne izmišljaj odgovore: ako odgovor nije u prezentaciji, a sigurno ga znaš, upiši ga i u "explanation" dodaj "Odgovor nije bio u prezentaciji – provjeri." Ako ga ne znaš, preskoči pitanje.
Pravila:
- Prepiši pitanje vjerno, na hrvatskom, bez numeracije runde.
- Slajd koji je samo naslov runde, pravila ili bodovi nije pitanje.
- Format: ABC ako ima ponuđene odgovore; Nabrajanje ili Damoklov mač (kad je jedna stavka otkrivena) za popise; Karijera za tablicu klubova; Transfer put za niz klubova; Asocijacija za polja A–D s konačnim rješenjem; Tragovi za postupne tragove; Slika ako se pitanje oslanja na sliku na slajdu (npr. "tko je na slici", "koji je ovo stadion"); Postava za postavu sa zacrnjenim igračima; inače Otvoreno.
- accepted: realne varijante koje bi netko upisao (npr. "Man Utd", "Bayern", ime bez kvačica). Ne ponavljaj odgovor.
- needs_full_name = true samo kad je prezime dvosmisleno (braća, isti prezimenjaci).
- topics: 1–3 teme iz popisa. "Domaći nogomet" = hrvatski i bh. klubovi i lige te reprezentacija BiH. "Reprezentacije" = samo reprezentacija Hrvatske.
- difficulty za ovu ekipu: zvijezde i čiste vijesti su 1–2; kultni igrači i putnici (Ibričić, Mornar, Kyrgiakos, Behrami, Lugano, Bocanegra) su 4; suci i opskurni detalji 5.

${PROFILE}`;

export async function extractFromSlides(slides: Slide[], from: number, to: number) {
  const all = slides
    .map((s) => `--- SLAJD ${s.n}${s.images.length ? ' [ima sliku]' : ''} ---\n${s.text}${s.notes ? `\n[bilješke] ${s.notes}` : ''}`)
    .join('\n');
  const res = await askJson<{ questions: ExtractedQuestion[] }>({
    model: MODELS.extract,
    system: SYSTEM,
    schema: SCHEMA,
    maxTokens: 32000,
    thinking: 'on',
    content: `Cijela prezentacija (za kontekst i odgovore):\n${all}\n\nVrati SAMO pitanja čiji je slajd s pitanjem između ${from} i ${to} (uključivo).`,
  });
  return res.questions.filter((q) => q.slide >= from && q.slide <= to);
}

export async function extractFromPdf(pdfBase64: string, from: number, to: number) {
  const res = await askJson<{ questions: ExtractedQuestion[] }>({
    model: MODELS.extract,
    system: SYSTEM,
    schema: SCHEMA,
    maxTokens: 32000,
    thinking: 'on',
    content: [
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } },
      { type: 'text', text: `Vrati SAMO pitanja čija je stranica s pitanjem između ${from} i ${to} (uključivo). "slide" = broj stranice.` },
    ],
  });
  return res.questions.filter((q) => q.slide >= from && q.slide <= to);
}
