-- Svaka povratna informacija o pitanjima (prijave ekipe, upute AI-ju, ručne izmjene, brisanja) se pamti…
create table public.ai_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  source text not null check (source in ('flag', 'admin_ai', 'admin_edit', 'admin_remove')),
  question_id bigint references public.questions (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  reason text,
  note text,
  before jsonb,
  after jsonb,
  ai_action text,
  processed_at timestamptz
);
create index ai_feedback_unprocessed_idx on public.ai_feedback (created_at) where processed_at is null;

-- …i iz nje AI izvlači pravila koja koristi generator, AI provjera i AI uređivanje
create table public.ai_rules (
  id bigint generated always as identity primary key,
  rule text not null,
  status text not null default 'active' check (status in ('active', 'replaced', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.ai_feedback enable row level security;
alter table public.ai_rules enable row level security;
create policy feedback_admin on public.ai_feedback for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy rules_admin on public.ai_rules for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.ai_feedback, public.ai_rules to authenticated, service_role;
