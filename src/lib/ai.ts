import 'server-only';
import Anthropic from '@anthropic-ai/sdk';

export const MODELS = {
  /** jeftin i brz – AI sudac */
  judge: process.env.ANTHROPIC_JUDGE_MODEL || 'claude-haiku-5-5',
  /** čitanje prezentacija i generiranje pitanja */
  extract: process.env.ANTHROPIC_EXTRACT_MODEL || 'claude-sonnet-5-5',
};

let client: Anthropic | null = null;

export function ai() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('Nedostaje ANTHROPIC_API_KEY');
  client ??= new Anthropic();
  return client;
}

export function hasAi() {
  return !!process.env.ANTHROPIC_API_KEY;
}

/** Pozovi model i vrati JSON prema shemi.
 * thinking: 'off' za kratke odluke (sudac, ocjena) – inače razmišljanje pojede limit tokena i odgovor ostane prazan;
 * 'on' za teže zadatke (čitanje prezentacija, pisanje pitanja) uz velik limit. */
export async function askJson<T>(opts: {
  model: string;
  system: string;
  content: Anthropic.MessageParam['content'];
  schema: Record<string, unknown>;
  maxTokens?: number;
  thinking?: 'off' | 'on';
  signal?: AbortSignal;
}): Promise<T> {
  const thinking = opts.thinking ?? 'off';
  const create = (off: 'between_tools' | 'disabled') =>
    ai()
      .messages.stream(
        {
          model: opts.model,
          max_tokens: opts.maxTokens ?? (thinking === 'on' ? 32000 : 4000),
          system: opts.system,
          messages: [{ role: 'user', content: opts.content }],
          thinking: thinking === 'on' ? { type: 'adaptive' } : { type: off },
          output_config: { format: { type: 'json_schema', schema: opts.schema }, ...(thinking === 'on' ? { effort: 'medium' as const } : {}) },
        },
        { signal: opts.signal },
      )
      .finalMessage();
  // Noviji modeli razmišljanje gase s "between_tools", stariji s "disabled" – probaj jedno pa drugo
  let res;
  try {
    res = await create('between_tools');
  } catch (e) {
    if (thinking === 'off' && e instanceof Error && /thinking/i.test(e.message)) res = await create('disabled');
    else throw e;
  }
  const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  if (!text) throw new Error(`AI je vratio prazan odgovor (stop_reason: ${res.stop_reason})`);
  if (res.stop_reason === 'max_tokens') throw new Error('AI odgovor je odrezan (max_tokens premalen)');
  return JSON.parse(text) as T;
}
