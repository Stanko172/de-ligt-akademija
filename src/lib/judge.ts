import 'server-only';
import { askJson, hasAi, MODELS } from './ai';

export type JudgeVerdict = { verdict: 'correct' | 'partial' | 'wrong'; reason: string };

const SYSTEM = `Ti si sudac na pub kvizu o nogometu (Hrvatska/BiH ekipa). Procjenjuješ je li upisani odgovor točan.
Pravila kao na pravom kvizu:
- Tipfeleri, kvačice, nadimci i uobičajeni skraćeni nazivi klubova su u redu.
- Za igrača je dovoljno prezime, osim ako pitanje izričito traži puno ime ili je prezime dvosmisleno u kontekstu pitanja.
- Ako pitanje traži više dijelova (npr. dva igrača, klub i godinu), a pogođen je samo dio → "partial".
- Krivi brojevi, godine ili druga osoba/klub → "wrong".
- Ako upisano sadrži točan odgovor uz nešto netočno što mijenja smisao → "wrong".
Odgovori kratkim razlogom na hrvatskom (najviše jedna rečenica).`;

const SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['correct', 'partial', 'wrong'] },
    reason: { type: 'string' },
  },
  required: ['verdict', 'reason'],
  additionalProperties: false,
};

export async function judge(question: string, expected: string, accepted: string[], typed: string): Promise<JudgeVerdict | null> {
  if (!hasAi()) return null;
  try {
    return await askJson<JudgeVerdict>({
      model: MODELS.judge,
      system: SYSTEM,
      schema: SCHEMA,
      maxTokens: 1000,
      content: `Pitanje: ${question}\nTočan odgovor: ${expected}${accepted.length ? `\nPrihvaćene varijante: ${accepted.join(', ')}` : ''}\nUpisano: ${typed}`,
    });
  } catch (e) {
    console.error('AI sudac nije uspio', e);
    return null;
  }
}
