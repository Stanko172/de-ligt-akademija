import 'server-only';
import { askJson, hasAi, MODELS } from './ai';
import { learnedRules } from './learning';
import { PROFILE } from './profile';

export const QUALITY_VERDICTS = ['ok', 'prelagano', 'pretesko', 'suho', 'sumnjivo'] as const;
export type QualityVerdict = (typeof QUALITY_VERDICTS)[number];
export type Quality = { verdict: QualityVerdict; note: string; checked_at: string };

export type RateInput = { prompt: string; answer: string; format: string; explanation?: string | null };

const SYSTEM = `Ti si urednik pitanja za nogometni pub kviz ekipe iz Hrvatske/BiH. Ocjenjuješ pitanja prema profilu ekipe (ispod) prije nego uđu u trening.
Za svako pitanje vrati jednu ocjenu:
- "ok": odgovara profilu, taman za ekipu.
- "prelagano": zvijezda, čista vijest, očita strana priče, pomoćna činjenica odmah otkriva odgovor (npr. imenuje klub uz koji se igrač veže).
- "pretesko": predaleko (prije ~1994.), previše nepoznat igrač, opskurni detalj bez traga, sudac, statistika koju nitko ne pamti.
- "suho": "tko je zabio/tko je bio" bez ijedne dodatne činjenice o odgovoru koja pomaže.
- "sumnjivo": ZNAŠ da je odgovor ili neka činjenica netočna (napiši koja i koja je točna), ili je pitanje dvosmisleno (više točnih odgovora). Ne označavaj "sumnjivo" samo zato što nešto ne možeš sam provjeriti – tada ocjenjuj ostalo kao da je točno.
"note": jedna kratka rečenica na hrvatskom: zašto, i ako nije "ok", kako popraviti. Budi strog, ali ne cjepidlači: ako je dovoljno dobro, "ok".
Karijera (tablica klubova s nastupima i golovima), Postava (igralište s brojevima dresova) i Slika (grb ili stadion uz kratko "Čiji je ovo grb?") su sami po sebi trag – za njih NIKAD "suho"; ocjenjuj samo je li igrač/utakmica prepoznatljiva (prelagano = zvijezda, pretesko = nitko ga ne zna).

${PROFILE}`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ratings'],
  properties: {
    ratings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'verdict', 'note'],
        properties: {
          index: { type: 'integer' },
          verdict: { type: 'string', enum: [...QUALITY_VERDICTS] },
          note: { type: 'string' },
        },
      },
    },
  },
};

/** AI ocjena kvalitete za više pitanja odjednom. Vraća null za pitanja koja nije ocijenio (ili ako nema AI-ja). */
export async function rateQuestions(qs: RateInput[]): Promise<(Quality | null)[]> {
  if (!qs.length || !hasAi()) return qs.map(() => null);
  const list = qs
    .map((q, i) => `#${i} [${q.format}]\nPitanje: ${q.prompt}\nOdgovor: ${q.answer}${q.explanation ? `\nObjašnjenje: ${q.explanation}` : ''}`)
    .join('\n\n');
  try {
    const res = await askJson<{ ratings: { index: number; verdict: QualityVerdict; note: string }[] }>({
      model: MODELS.judge,
      system: SYSTEM + (await learnedRules()),
      schema: SCHEMA,
      maxTokens: 2000 + qs.length * 300,
      content: `Ocijeni ova pitanja:\n\n${list}`,
    });
    const now = new Date().toISOString();
    return qs.map((_, i) => {
      const r = res.ratings.find((x) => x.index === i);
      return r ? { verdict: r.verdict, note: r.note, checked_at: now } : null;
    });
  } catch (e) {
    console.error('AI provjera kvalitete nije uspjela', e);
    return qs.map(() => null);
  }
}
