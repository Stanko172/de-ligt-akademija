-- Bingo: nova igra (sam i 1 na 1)
alter table public.duels drop constraint duels_kind_check;
alter table public.duels add constraint duels_kind_check check (kind in ('penali','sezdeset','prezivljavanje','karijera','toplista','visanize','redoslijed','uljez','veze','bingo'));
alter table public.solo_runs drop constraint solo_runs_game_check;
alter table public.solo_runs add constraint solo_runs_game_check check (game in ('prezivljavanje','karijera','toplista','visanize','redoslijed','uljez','veze','bingo'));
alter table public.game_items drop constraint game_items_game_check;
alter table public.game_items add constraint game_items_game_check check (game in ('visanize','redoslijed','uljez','veze','bingo'));
