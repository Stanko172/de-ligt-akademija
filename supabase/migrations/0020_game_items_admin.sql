-- Sadržaj igara u adminu: težina, izvor, skice
alter table public.game_items add column if not exists difficulty smallint not null default 2 check (difficulty between 1 and 3);
alter table public.game_items add column if not exists source text not null default 'admin';
alter table public.game_items drop constraint if exists game_items_status_check;
alter table public.game_items add constraint game_items_status_check check (status in ('active','archived','draft'));
create index if not exists game_items_game_status on public.game_items (game, status);
