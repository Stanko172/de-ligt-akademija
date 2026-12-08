-- Lanac: nova igra (koristi igrače iz Binga)
alter table public.duels drop constraint duels_kind_check;
alter table public.duels add constraint duels_kind_check check (kind in ('penali','sezdeset','prezivljavanje','karijera','toplista','visanize','redoslijed','uljez','veze','bingo','lanac'));
alter table public.solo_runs drop constraint solo_runs_game_check;
alter table public.solo_runs add constraint solo_runs_game_check check (game in ('prezivljavanje','karijera','toplista','visanize','redoslijed','uljez','veze','bingo','lanac'));
