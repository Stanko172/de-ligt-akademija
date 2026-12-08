import 'server-only';
import { createHash } from 'node:crypto';

/** Je li lozinka procurila u poznatim curenjima podataka (HaveIBeenPwned, k-anonimnost:
 *  šalje se samo prvih 5 znakova SHA-1 hasha, nikad lozinka). Ako servis ne odgovori, ne blokiramo. */
export async function isPwned(password: string): Promise<boolean> {
  const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true', 'user-agent': 'DeLigtAkademija' },
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const suffix = hash.slice(5);
    return (await res.text()).split('\n').some((line) => {
      const [s, count] = line.trim().split(':');
      return s === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}

export const PWNED_MESSAGE = 'Ta se lozinka pojavila u curenjima podataka na internetu. Odaberi drugu.';
