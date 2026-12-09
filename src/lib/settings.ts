import 'server-only';
import { createAdminClient } from './supabase/admin';

/** Je li automatsko tjedno pokretanje generatora uključeno (zadano: da). */
export async function isAutoGenerate() {
  const { data } = await createAdminClient().from('app_settings').select('value').eq('key', 'generator_auto').maybeSingle();
  return data?.value !== false;
}

export async function setAutoGenerate(on: boolean) {
  await createAdminClient().from('app_settings').upsert({ key: 'generator_auto', value: on, updated_at: new Date().toISOString() });
}


/** Testna faza: na vrhu početne je traka „Javi dojam” (zadano: uključeno). */
export async function isTestPhase() {
  const { data } = await createAdminClient().from('app_settings').select('value').eq('key', 'test_phase').maybeSingle();
  return data?.value !== false;
}

export async function setTestPhase(on: boolean) {
  await createAdminClient().from('app_settings').upsert({ key: 'test_phase', value: on, updated_at: new Date().toISOString() });
}
