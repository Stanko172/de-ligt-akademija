-- Generator radi u koracima (svaki u svom pozivu funkcije, jer Vercel jedan poziv prekida nakon 5 min)
alter table public.generation_runs add column stage text not null default 'learn';
alter table public.generation_runs add column state jsonb not null default '{}'::jsonb;
alter table public.generation_runs add column heartbeat_at timestamptz not null default now();
