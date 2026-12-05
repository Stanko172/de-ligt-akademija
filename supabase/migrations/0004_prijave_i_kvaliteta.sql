-- Prijave loših pitanja iz treninga + AI ocjena kvalitete novih pitanja

-- Pitanje koje je ekipa prijavila privremeno izlazi iz treninga dok ga admin ne pregleda
alter table public.questions drop constraint questions_status_check;
alter table public.questions add constraint questions_status_check
  check (status in ('draft', 'active', 'archived', 'flagged'));

-- AI provjera po profilu ekipe: {"verdict": "ok"|"prelagano"|"pretesko"|"suho"|"sumnjivo", "note": "…", "checked_at": "…"}
alter table public.questions add column quality jsonb;

create table public.question_flags (
  id bigint generated always as identity primary key,
  question_id bigint not null references public.questions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('prelagano', 'pretesko', 'netocno', 'nejasno', 'drugo')),
  note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (question_id, user_id)
);
create index question_flags_open_idx on public.question_flags (question_id) where resolved_at is null;

alter table public.question_flags enable row level security;
create policy flags_insert_own on public.question_flags for insert to authenticated
  with check (user_id = auth.uid());
create policy flags_read on public.question_flags for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy flags_update on public.question_flags for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy flags_delete_admin on public.question_flags for delete to authenticated
  using (public.is_admin());

grant select, insert, update, delete on public.question_flags to authenticated, service_role;
