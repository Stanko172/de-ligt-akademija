import 'server-only';
import { createHmac } from 'node:crypto';

/** Ime Realtime kanala s tajnim dodatkom: zna ga samo član ekipe / igrač dvoboja (dobije ga od servera). */
export function channelName(kind: 'team' | 'duel', id: number) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'dev';
  const sig = createHmac('sha256', secret).update(`${kind}:${id}`).digest('hex').slice(0, 20);
  return `${kind}-${id}-${sig}`;
}
