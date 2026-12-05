-- De Ligt Akademija – početna shema
-- Pokreni u Supabase → SQL Editor (ili `supabase db push`).

create extension if not exists pg_trgm with schema extensions;

-- ───────────────────────── Članovi ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{2,32}$'),
  display_name text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  must_change_password boolean not null default true,
  focus_topics text[] not null default '{}',   -- teme koje admin dodijeli članu ("vlasnik teme")
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ───────────────────────── Prezentacije (upload) ─────────────────────────
create table public.uploads (
  id bigint generated always as identity primary key,
  quiz_date date,
  venue text,
  file_path text not null,
  file_kind text not null check (file_kind in ('pptx', 'pdf')),
  slides jsonb,                 -- [{n, text}] za PPTX
  status text not null default 'uploaded' check (status in ('uploaded', 'extracting', 'review', 'done', 'failed')),
  error text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Pitanja ─────────────────────────
create table public.questions (
  id bigint generated always as identity primary key,
  prompt text not null,
  answer text not null,                         -- odgovor kako se prikazuje
  accepted text[] not null default '{}',        -- prihvaćene varijante (uz answer)
  explanation text,                             -- dodatno objašnjenje nakon odgovora
  format text not null default 'Otvoreno' check (format in (
    'Otvoreno', 'ABC', 'Karijera', 'Transfer put', 'Postava', 'Slika', 'Tragovi', 'Asocijacija', 'Nabrajanje', 'Damoklov mač'
  )),
  options jsonb,                                -- ABC: ["A) …", "B) …", …]; correct_option = indeks
  correct_option int,
  list_items jsonb,                             -- Nabrajanje: [{"answer": "Modrić", "accepted": ["Luka Modric"]}]
  revealed_item text,                           -- Damoklov mač: otkrivena stavka
  needs_full_name boolean not null default false,
  image_url text,
  topics text[] not null default '{}',
  trick text,
  difficulty int not null default 3 check (difficulty between 1 and 5),
  source_url text,
  source_label text,
  verified boolean not null default false,
  status text not null default 'active' check (status in ('draft', 'active', 'archived')),
  origin text not null default 'manual' check (origin in ('seed', 'upload', 'manual', 'generated')),
  upload_id bigint references public.uploads (id) on delete set null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  published_at timestamptz                      -- kad je postalo aktivno ("aktualno" za trening)
);
create index questions_status_idx on public.questions (status);
create index questions_topics_idx on public.questions using gin (topics);
create index questions_prompt_trgm on public.questions using gin (prompt extensions.gin_trgm_ops);

-- ───────────────────────── Ponavljanje (po članu i pitanju) ─────────────────────────
create table public.reviews (
  user_id uuid not null references public.profiles (id) on delete cascade,
  question_id bigint not null references public.questions (id) on delete cascade,
  correct_streak int not null default 0,
  seen_count int not null default 0,
  last_result text check (last_result in ('nisam', 'napola', 'znao')),
  last_seen_at timestamptz,
  last_correct_at timestamptz,
  due_at timestamptz,
  learned boolean not null default false,      -- trenutno izvan dnevnog treninga
  learned_at timestamptz,                       -- prvi put naučeno; nikad se ne briše (brojka samo raste)
  primary key (user_id, question_id)
);
create index reviews_due_idx on public.reviews (user_id, due_at);

create table public.attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  question_id bigint not null references public.questions (id) on delete cascade,
  result text not null check (result in ('nisam', 'napola', 'znao')),
  typed_answer text,
  auto_verdict text check (auto_verdict in ('correct', 'partial', 'wrong')),
  created_at timestamptz not null default now()
);
create index attempts_user_time_idx on public.attempts (user_id, created_at desc);

-- Odluke AI suca (admin ih povremeno pregleda)
create table public.ai_judgements (
  id bigint generated always as identity primary key,
  question_id bigint not null references public.questions (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  expected text not null,
  typed text not null,
  verdict text not null check (verdict in ('correct', 'partial', 'wrong')),
  reason text,
  admin_override text check (admin_override in ('correct', 'partial', 'wrong')),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Kviz i dolasci ─────────────────────────
create table public.quizzes (
  id bigint generated always as identity primary key,
  starts_at timestamptz not null,
  venue text not null,
  note text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.rsvps (
  quiz_id bigint not null references public.quizzes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('dolazim', 'mozda', 'ne')),
  reason text,
  updated_at timestamptz not null default now(),
  primary key (quiz_id, user_id)
);

-- ───────────────────────── Pravila pristupa (RLS) ─────────────────────────
alter table public.profiles enable row level security;
alter table public.uploads enable row level security;
alter table public.questions enable row level security;
alter table public.reviews enable row level security;
alter table public.attempts enable row level security;
alter table public.ai_judgements enable row level security;
alter table public.quizzes enable row level security;
alter table public.rsvps enable row level security;

-- Članovi: svi prijavljeni vide ekipu; promjene radi admin (preko servisnog ključa) ili sam član kroz funkcije.
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_admin on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy uploads_admin on public.uploads for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy questions_read on public.questions for select to authenticated using (status = 'active' or public.is_admin());
create policy questions_admin on public.questions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Napredak: svi vide (Ekipa ekran), svatko piše samo svoje.
create policy reviews_read on public.reviews for select to authenticated using (true);
create policy reviews_write on public.reviews for insert to authenticated with check (user_id = auth.uid());
create policy reviews_update on public.reviews for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy attempts_read on public.attempts for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy attempts_write on public.attempts for insert to authenticated with check (user_id = auth.uid());

create policy judgements_admin on public.ai_judgements for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy quizzes_read on public.quizzes for select to authenticated using (true);
create policy quizzes_admin on public.quizzes for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy rsvps_read on public.rsvps for select to authenticated using (true);
create policy rsvps_write on public.rsvps for insert to authenticated with check (user_id = auth.uid());
create policy rsvps_update on public.rsvps for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Član smije sam ugasiti zastavicu "promijeni lozinku" nakon što je promijeni.
create or replace function public.password_changed()
returns void
language sql security definer set search_path = public
as $$
  update public.profiles set must_change_password = false where id = auth.uid();
$$;
revoke execute on function public.password_changed() from public, anon;
grant execute on function public.password_changed() to authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ───────────────────────── Spremište za prezentacije ─────────────────────────
insert into storage.buckets (id, name, public) values ('prezentacije', 'prezentacije', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('slike', 'slike', true)
  on conflict (id) do nothing;

create policy prezentacije_admin on storage.objects for all to authenticated
  using (bucket_id = 'prezentacije' and public.is_admin())
  with check (bucket_id = 'prezentacije' and public.is_admin());
create policy slike_admin on storage.objects for all to authenticated
  using (bucket_id = 'slike' and public.is_admin())
  with check (bucket_id = 'slike' and public.is_admin());
