
-- tajne koje server sam generira (npr. VAPID ključevi); dostupno samo service roleu
create table public.app_secrets (key text primary key, value text not null, created_at timestamptz not null default now());
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
