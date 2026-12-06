-- Postavke aplikacije (npr. je li automatski tjedni generator uključen)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
create policy "admin čita postavke" on public.app_settings for select using (public.is_admin());
insert into public.app_settings (key, value) values ('generator_auto', 'true'::jsonb) on conflict (key) do nothing;
