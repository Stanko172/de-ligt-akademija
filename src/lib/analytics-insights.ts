import { featureLabel, gameLabel } from './analytics';

/** Oblik podataka koji vraća baza (admin_analytics). */
export type Analytics = {
  days: number;
  kpi: {
    users: number; users_new: number; users_new_prev: number; teams: number; teams_new: number;
    dau: number; wau: number; wau_prev: number; mau: number; feedback_new: number; errors: number;
  };
  series: { day: string; active: number; new: number }[];
  features: { feature: string; users: number; uses: number; uses_prev: number; last: string | null }[];
  games: { game: string; started: number; finished: number; users: number }[];
  funnel: { registered: number; played: number; returned: number; week2: number; active7: number };
  teams: { id: number; name: string; status: string; demo: boolean; created: string; members: number; active7: number; last: string | null }[];
  pages: { path: string; views: number; users: number }[];
  devices: { sessions: number; installed: number; mobile: number; guests: number };
  errors: { message: string | null; path: string | null; n: number; users: number; last: string }[];
  feedback: { id: number; rating: number | null; message: string | null; path: string | null; at: string; seen: boolean; who: string | null; team: string | null }[];
  rating: { avg: number | null; n: number };
  flags: number;
};

export type Insight = { tone: 'ok' | 'warn' | 'bad' | 'neutral'; text: string };

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/**
 * Kratki zaključci „na što paziti” iz brojki. Pragovi su namjerno jednostavni –
 * s malo korisnika sve je okvirno, pa svaki zaključak navodi i brojke.
 */
export function insights(a: Analytics, now = Date.now()): Insight[] {
  const out: Insight[] = [];
  const { kpi } = a;

  // aktivnost tjedan na tjedan
  if (kpi.wau_prev >= 3) {
    const ch = pct(kpi.wau - kpi.wau_prev, kpi.wau_prev);
    if (ch <= -25) out.push({ tone: 'bad', text: `Aktivnih ovaj tjedan je ${kpi.wau}, prošli tjedan ${kpi.wau_prev} (${ch} %). Ljudi otpadaju.` });
    else if (ch >= 25) out.push({ tone: 'ok', text: `Aktivnih ovaj tjedan je ${kpi.wau}, prošli tjedan ${kpi.wau_prev} (+${ch} %).` });
  }

  // novi korisnici koji se ne vrate
  const f = a.funnel;
  if (f.registered >= 3) {
    if (pct(f.played, f.registered) < 60) out.push({ tone: 'warn', text: `Od ${f.registered} novih samo ${f.played} je išta odigralo. Početni ekran ili prvi korak nisu jasni.` });
    if (pct(f.returned, f.registered) < 40) out.push({ tone: 'warn', text: `Samo ${f.returned} od ${f.registered} novih vratilo se neki drugi dan.` });
  }

  // mini igre koje ljudi napuštaju
  for (const g of a.games) {
    if (g.started >= 5 && pct(g.finished, g.started) < 70) {
      out.push({ tone: 'warn', text: `${gameLabel(g.game)}: završeno ${g.finished} od ${g.started} započetih (${pct(g.finished, g.started)} %). Možda preteško, predugo ili nejasno.` });
    }
  }

  // dijelovi koje (skoro) nitko ne koristi – kandidati za izbacivanje ili bolje mjesto
  const real = a.features.filter((x) => !x.feature.startsWith('stranica:'));
  const active = Math.max(kpi.mau, 1);
  for (const x of real) {
    const idle = x.last ? (now - new Date(x.last).getTime()) / 864e5 : Infinity;
    if (x.users === 0 && x.uses_prev > 0) out.push({ tone: 'warn', text: `${featureLabel(x.feature)}: nitko u zadnjih ${a.days} dana (prije toga ${x.uses_prev} korištenja).` });
    else if (kpi.mau >= 5 && x.users > 0 && x.users / active < 0.2 && idle > 7) out.push({ tone: 'neutral', text: `${featureLabel(x.feature)}: koristi ga samo ${x.users} od ${kpi.mau} aktivnih, zadnji put prije ${Math.round(idle)} dana.` });
  }

  if (kpi.errors >= 5) out.push({ tone: 'bad', text: `${kpi.errors} grešaka u pregledniku u zadnjih ${a.days} dana – pogledaj popis dolje.` });
  if (a.rating.n >= 3 && a.rating.avg !== null && a.rating.avg < 3.5) out.push({ tone: 'warn', text: `Prosječna ocjena testera je ${a.rating.avg} (${a.rating.n} ocjena).` });
  if (kpi.feedback_new > 0) out.push({ tone: 'neutral', text: `${kpi.feedback_new} ${kpi.feedback_new === 1 ? 'novi dojam čeka' : 'novih dojmova čeka'} da ih pročitaš.` });

  if (a.devices.sessions >= 10) {
    const inst = pct(a.devices.installed, a.devices.sessions);
    if (inst < 30) out.push({ tone: 'neutral', text: `Samo ${inst} % otvaranja je iz instalirane aplikacije. Podsjeti ljude da je dodaju na početni zaslon (obavijesti rade samo tada na iPhoneu).` });
  }

  return out;
}
