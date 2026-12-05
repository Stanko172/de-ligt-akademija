-- Prezentacije s odigranih kvizova postaju materijal za AI (primjeri stila), a ne pitanja za trening.
create table public.reference_questions (
  id bigint generated always as identity primary key,
  upload_id bigint references public.uploads (id) on delete cascade,
  prompt text not null,
  answer text not null,
  format text not null default 'Otvoreno',
  topics text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index reference_questions_upload_idx on public.reference_questions (upload_id);

-- Dnevnik pokretanja AI generatora
create table public.generation_runs (
  id bigint generated always as identity primary key,
  trigger text not null check (trigger in ('cron', 'manual')),
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  added_active int not null default 0,
  added_draft int not null default 0,
  log text
);

alter table public.reference_questions enable row level security;
alter table public.generation_runs enable row level security;
create policy reference_admin on public.reference_questions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy runs_admin on public.generation_runs for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.reference_questions, public.generation_runs to authenticated, service_role;
