-- Težina sadržaja i razina igrača (Elo/Rasch) – vidi src/lib/skill.ts
alter table public.questions add column if not exists rating real;
alter table public.questions add column if not exists rating_n integer not null default 0;
alter table public.game_items add column if not exists rating real;
alter table public.game_items add column if not exists rating_n integer not null default 0;
create table if not exists public.skills (
  user_id uuid not null references public.profiles(id) on delete cascade,
  domain text not null, rating real not null default 1100, n integer not null default 0,
  updated_at timestamptz not null default now(), primary key (user_id, domain)
);
alter table public.skills enable row level security;
create table if not exists public.skill_seen (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, item_id bigint not null, created_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);
alter table public.skill_seen enable row level security;
-- funkcija rate_answer: vidi migraciju skill_ratings u Supabaseu (ista definicija)
