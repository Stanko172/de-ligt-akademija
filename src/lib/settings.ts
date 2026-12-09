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

/** Dnevna AI procjena težine novog sadržaja (cron u 18 h). Zadano isključeno – troši AI tokene. */
export async function isAutoCalibrate() {
  const { data } = await createAdminClient().from('app_settings').select('value').eq('key', 'calibrate_auto').maybeSingle();
  return data?.value === true;
}

export async function setAutoCalibrate(on: boolean) {
  await createAdminClient().from('app_settings').upsert({ key: 'calibrate_auto', value: on, updated_at: new Date().toISOString() });
}
