// Napravi prvog admina (Stanko). Pokreni jednom, lokalno:
//   node --env-file=.env.local scripts/create-admin.mjs stanko "Stanko" privremena-lozinka
import { createClient } from '@supabase/supabase-js';

const [username, name, password] = process.argv.slice(2);
if (!username || !name || !password) {
  console.error('Upotreba: node --env-file=.env.local scripts/create-admin.mjs <korisnicko-ime> "<Ime>" <lozinka>');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Nedostaju NEXT_PUBLIC_SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY u .env.local');
  process.exit(1);
}
const domain = process.env.AUTH_EMAIL_DOMAIN || 'clan.deligt.app';
const sb = createClient(url, key, { auth: { persistSession: false } });
const uname = username.toLowerCase();
const { data, error } = await sb.auth.admin.createUser({ email: `${uname}@${domain}`, password, email_confirm: true });
if (error) {
  console.error('Nije uspjelo:', error.message);
  process.exit(1);
}
const { error: pErr } = await sb.from('profiles').insert({ id: data.user.id, username: uname, display_name: name, role: 'admin', must_change_password: false });
if (pErr) {
  console.error('Profil nije spremljen:', pErr.message);
  process.exit(1);
}
console.log(`Admin ${name} (${uname}) je spreman. Prijavi se u aplikaciju.`);
