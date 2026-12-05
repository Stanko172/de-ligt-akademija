-- Generator radi u pozadini; admin ga može zaustaviti
alter table public.generation_runs add column cancel_requested boolean not null default false;
alter table public.generation_runs drop constraint generation_runs_status_check;
alter table public.generation_runs add constraint generation_runs_status_check check (status in ('running', 'done', 'failed', 'cancelled'));
