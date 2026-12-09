-- Lanac: slagalice u game_items, AI presude o suigračima se pamte
alter table public.game_items drop constraint game_items_game_check;
alter table public.game_items add constraint game_items_game_check check (game in ('visanize','redoslijed','uljez','veze','bingo','lanac'));
create table if not exists public.chain_links (
  a_key text not null, b_key text not null, a_name text not null, b_name text not null,
  ok boolean not null, sure boolean not null default true, via text,
  created_at timestamptz not null default now(), primary key (a_key, b_key)
);
alter table public.chain_links enable row level security;
create table if not exists public.chain_names (
  typed_key text primary key, name text not null, name_key text not null, created_at timestamptz not null default now()
);
alter table public.chain_names enable row level security;
alter table public.game_items add column if not exists search text generated always as (lower(payload::text)) stored;
