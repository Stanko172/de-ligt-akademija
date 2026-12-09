-- Klubovi s Wikipedije → naša šifra kluba i liga; predmemorija karijera igrača s Wikipedije
create table if not exists public.club_map (
  key text primary key, label text not null, code text, league text,
  reserve boolean not null default false, source text not null default 'admin', created_at timestamptz not null default now()
);
alter table public.club_map enable row level security;
create table if not exists public.player_wiki (
  key text primary key, title text, data jsonb, fetched_at timestamptz not null default now()
);
alter table public.player_wiki enable row level security;
