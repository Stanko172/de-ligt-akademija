
-- tajne koje server sam generira (npr. VAPID ključevi); dostupno samo service roleu
create table public.app_secrets (key text primary key, value text not null, created_at timestamptz not null default now());
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

-- rejting dvoboja (Elo): odvojen od XP-a, može rasti i padati
alter table public.profiles add column duel_rating int not null default 1000, add column duel_games int not null default 0;
alter table public.duels add column rated boolean not null default false, add column delta_challenger int, add column delta_opponent int;
