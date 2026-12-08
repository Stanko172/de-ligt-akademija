-- Ekipe, dnevni kviz s ligom, igre 1 na 1, kvizovi ekipe i vrsta pitanja.
-- Nove tablice čita i piše samo server (servisni ključ) nakon provjere prijave, pa RLS nema politika za klijenta.

-- ───────────────────────── Vrsta pitanja (što pita, odvojeno od formata) ─────────────────────────
alter table public.questions add column if not exists kind text;
create index if not exists questions_kind_idx on public.questions (kind);

-- ───────────────────────── Ekipe ─────────────────────────
create table public.teams (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 40),
  invite_code text not null unique default encode(extensions.gen_random_bytes(6), 'hex'),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.teams enable row level security;
create policy teams_read on public.teams for select to authenticated using (true);

alter table public.profiles
  add column if not exists team_id bigint references public.teams (id) on delete set null,
  add column if not exists team_role text not null default 'member' check (team_role in ('admin', 'member'));
create index if not exists profiles_team_idx on public.profiles (team_id);

-- postojeći članovi postaju prva ekipa
with t as (insert into public.teams (name, status) values ('Ctrl Alt De Ligt', 'active') returning id)
update public.profiles p set team_id = t.id, team_role = case when p.role = 'admin' then 'admin' else 'member' end from t;

-- ───────────────────────── Dnevni kviz ─────────────────────────
create table public.daily_quizzes (
  day date primary key,
  question_ids bigint[] not null,
  created_at timestamptz not null default now()
);

create table public.daily_plays (
  day date not null references public.daily_quizzes (day) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_id bigint references public.teams (id) on delete set null,
  current_index int not null default 0,
  q_started_at timestamptz,
  answers jsonb not null default '[]',
  score int not null default 0,
  correct int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (day, user_id)
);
create index daily_plays_team_idx on public.daily_plays (team_id, day);

-- kapetan (pobjednik lige) po ekipi i mjesecu – upisuje se kad mjesec završi
create table public.team_captains (
  team_id bigint not null references public.teams (id) on delete cascade,
  month date not null,
  user_id uuid references public.profiles (id) on delete set null,
  points int not null default 0,
  primary key (team_id, month)
);

-- ───────────────────────── Igre 1 na 1 ─────────────────────────
create table public.game_tasks (
  id bigint generated always as identity primary key,
  prompt text not null,
  example text,
  difficulty int not null default 3 check (difficulty between 1 and 5),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);

-- svaki odgovor koji je AI jednom ocijenio se pamti, pa drugi put ne treba novi poziv
create table public.task_answers (
  task_id bigint not null references public.game_tasks (id) on delete cascade,
  norm text not null,
  display text not null,
  verdict text not null check (verdict in ('correct', 'wrong')),
  reason text,
  created_at timestamptz not null default now(),
  primary key (task_id, norm)
);

create table public.duels (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('penali', 'sezdeset')),
  code text not null unique default encode(extensions.gen_random_bytes(5), 'hex'),
  challenger uuid not null references public.profiles (id) on delete cascade,
  opponent uuid references public.profiles (id) on delete cascade,
  status text not null default 'open' check (status in ('open', 'sudden', 'done', 'declined')),
  question_ids bigint[],
  sudden_ids bigint[],
  task_id bigint references public.game_tasks (id) on delete set null,
  winner uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index duels_challenger_idx on public.duels (challenger, created_at desc);
create index duels_opponent_idx on public.duels (opponent, created_at desc);

create table public.duel_plays (
  duel_id bigint not null references public.duels (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  phase text not null default 'main' check (phase in ('main', 'sudden')),
  current_index int not null default 0,
  q_started_at timestamptz,
  answers jsonb not null default '[]',
  sudden jsonb not null default '[]',
  score int not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (duel_id, user_id)
);

-- ───────────────────────── Kvizovi ekipe (članovi ih slažu) ─────────────────────────
create table public.team_quizzes (
  id bigint generated always as identity primary key,
  team_id bigint not null references public.teams (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  created_by uuid references public.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index team_quizzes_team_idx on public.team_quizzes (team_id, status);

create table public.team_quiz_questions (
  id bigint generated always as identity primary key,
  quiz_id bigint not null references public.team_quizzes (id) on delete cascade,
  position int not null default 0,
  format text not null check (format in ('Otvoreno', 'ABC', 'Nabrajanje', 'Slika')),
  kind text not null,
  prompt text not null,
  answer text not null,
  accepted text[] not null default '{}',
  options jsonb,
  correct_option int,
  list_items jsonb,
  image_url text,
  explanation text,
  ai_note text,
  created_at timestamptz not null default now()
);
create index team_quiz_questions_quiz_idx on public.team_quiz_questions (quiz_id, position);

create table public.team_quiz_plays (
  quiz_id bigint not null references public.team_quizzes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  answers jsonb not null default '[]',
  score int not null default 0,
  correct int not null default 0,
  finished_at timestamptz,
  primary key (quiz_id, user_id)
);

alter table public.daily_quizzes enable row level security;
alter table public.daily_plays enable row level security;
alter table public.team_captains enable row level security;
alter table public.game_tasks enable row level security;
alter table public.task_answers enable row level security;
alter table public.duels enable row level security;
alter table public.duel_plays enable row level security;
alter table public.team_quizzes enable row level security;
alter table public.team_quiz_questions enable row level security;
alter table public.team_quiz_plays enable row level security;

-- ───────────────────────── Vrsta za postojeća pitanja (pravila, bez AI-ja) ─────────────────────────
update public.questions set kind = case
  when format in ('Karijera', 'Transfer put') then 'Karijera'
  when format = 'Postava' then 'Postava'
  when prompt ilike '%grb%' then 'Grb'
  when prompt ~* 'stadion' then 'Stadion'
  when prompt ~* '(trener|izbornik|menadžer|vodio momčad)' then 'Trener'
  when prompt ~* '(transfer|prešao|prelazak|kupio|prodan|odšteta|milijuna eura)' then 'Transfer'
  when prompt ~* '(rezultat|završila|završilo|pobijedi|pobjed|poraz|remi|utakmic)' then 'Utakmica'
  when prompt ~* '(rekord|najviše|najbolji strijelac|najmlađi|najstariji)' then 'Rekord'
  when prompt ~* '(osvoji|trofej|naslov|pehar|prvak|kup )' then 'Trofej'
  when format = 'Tragovi' or prompt ~* '(koji igrač|kojeg igrača|kojem igraču|tko je|tko ga|koji je vratar|koji napadač)' then 'Igrač'
  when prompt ~* '(klub|momčad)' then 'Klub'
  else 'Ostalo' end
where kind is null;

-- (primijenjeno odvojeno) okidač za vrstu i sat za kvizove ekipe
create or replace function public.guess_kind(p_format text, p_prompt text) returns text
language sql immutable as $$
  select case
    when p_format in ('Karijera', 'Transfer put') then 'Karijera'
    when p_format = 'Postava' then 'Postava'
    when p_prompt ilike '%grb%' then 'Grb'
    when p_prompt ~* 'stadion' then 'Stadion'
    when p_prompt ~* '(trener|izbornik|menadžer|vodio momčad)' then 'Trener'
    when p_prompt ~* '(transfer|prešao|prelazak|kupio|prodan|odšteta|milijuna eura)' then 'Transfer'
    when p_prompt ~* '(rezultat|završila|završilo|pobijedi|pobjed|poraz|remi|utakmic)' then 'Utakmica'
    when p_prompt ~* '(rekord|najviše|najbolji strijelac|najmlađi|najstariji)' then 'Rekord'
    when p_prompt ~* '(osvoji|trofej|naslov|pehar|prvak|kup )' then 'Trofej'
    when p_format = 'Tragovi' or p_prompt ~* '(koji igrač|kojeg igrača|kojem igraču|tko je|tko ga|koji je vratar|koji napadač)' then 'Igrač'
    when p_prompt ~* '(klub|momčad)' then 'Klub'
    else 'Ostalo' end
$$;

create or replace function public.questions_set_kind() returns trigger
language plpgsql as $$
begin
  if new.kind is null or new.kind = '' then
    new.kind := public.guess_kind(new.format, new.prompt);
  end if;
  return new;
end $$;

create trigger questions_set_kind before insert or update of kind, format, prompt on public.questions
for each row execute function public.questions_set_kind();

alter table public.team_quiz_plays
  add column if not exists current_index int not null default 0,
  add column if not exists q_started_at timestamptz,
  add column if not exists started_at timestamptz not null default now();

-- ───────────────────────── Sigurnost i indeksi (primijenjeno odvojeno) ─────────────────────────
alter table public.team_quiz_questions add column if not exists ai_checked_at timestamptz;
drop policy if exists teams_read on public.teams;
create or replace function public.my_team_id() returns bigint
language sql stable security definer set search_path = public
as $$ select team_id from public.profiles where id = auth.uid() $$;
revoke execute on function public.my_team_id() from public, anon;
grant execute on function public.my_team_id() to authenticated;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or team_id = (select public.my_team_id()));
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()) or user_id in (select p.id from public.profiles p where p.team_id = (select public.my_team_id())));
drop policy if exists reviews_write on public.reviews;
create policy reviews_write on public.reviews for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists reviews_update on public.reviews;
create policy reviews_update on public.reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists attempts_read on public.attempts;
create policy attempts_read on public.attempts for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists attempts_write on public.attempts;
create policy attempts_write on public.attempts for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists flags_insert_own on public.question_flags;
create policy flags_insert_own on public.question_flags for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists flags_read on public.question_flags;
create policy flags_read on public.question_flags for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists flags_update on public.question_flags;
create policy flags_update on public.question_flags for update to authenticated using (user_id = (select auth.uid()) or (select public.is_admin())) with check (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists quizzes_read on public.quizzes;
drop policy if exists rsvps_read on public.rsvps;
drop policy if exists rsvps_write on public.rsvps;
drop policy if exists rsvps_update on public.rsvps;
alter function public.guess_kind(text, text) set search_path = public;
alter function public.questions_set_kind() set search_path = public;
create index if not exists daily_plays_user_idx on public.daily_plays (user_id, day);
create index if not exists daily_plays_day_idx on public.daily_plays (day, score) where finished_at is not null;
create index if not exists duel_plays_user_idx on public.duel_plays (user_id, started_at);
create index if not exists duels_task_idx on public.duels (task_id);
create index if not exists team_quiz_plays_user_idx on public.team_quiz_plays (user_id);
create index if not exists reviews_question_idx on public.reviews (question_id);
create index if not exists attempts_question_idx on public.attempts (question_id);
create index if not exists ai_judgements_question_idx on public.ai_judgements (question_id);
create index if not exists team_captains_user_idx on public.team_captains (user_id);
