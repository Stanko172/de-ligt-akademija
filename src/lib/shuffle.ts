/** Nasumičnost sa sjemenom: isti igrač + ista igra = uvijek isti raspored (i kod osvježavanja), a različiti igrači dobiju različit. */
export function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Raspored pozicija 0..n-1 za igrača. keepFirst/keepLast drže prvo (zagrijavanje) i zadnje (najteže) pitanje na mjestu. */
export function playOrder(n: number, seed: string, opts: { keepFirst?: boolean; keepLast?: boolean } = {}) {
  const idx = Array.from({ length: n }, (_, i) => i);
  const lo = opts.keepFirst && n > 2 ? 1 : 0;
  const hi = opts.keepLast && n > 2 ? n - 1 : n;
  const rnd = seeded(seed);
  for (let i = hi - 1; i > lo; i--) {
    const j = lo + Math.floor(rnd() * (i - lo + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

/** ABC: odgovori u drugačijem redoslijedu za svakog igrača (točan odgovor se prati). */
export function shuffleOptions<Q extends { format: string; options: string[] | null; correct_option: number | null }>(q: Q, seed: string): Q {
  if (q.format !== 'ABC' || !q.options || q.options.length < 2) return q;
  const clean = q.options.map((o) => o.replace(/^[A-H]\)\s*/, ''));
  const order = playOrder(clean.length, seed);
  return {
    ...q,
    options: order.map((i) => clean[i]),
    correct_option: q.correct_option == null ? null : order.indexOf(q.correct_option),
  };
}
