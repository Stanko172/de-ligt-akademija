-- Analitika korištenja i dojmovi testera.
-- Sve se bilježi u našoj bazi (bez vanjskih servisa). Čita samo glavni admin preko service role.

-- Demo ekipe (ručno unesene za izgled ljestvica) ne ulaze u analitiku, osim ako admin to uključi.
alter table public.teams add column if not exists is_demo boolean not null default false;
update public.teams t set is_demo = true
where not exists (
  select 1 from public.profiles p join auth.users u on u.id = p.id
  where p.team_id = t.id and u.last_sign_in_at is not null
);

-- Događaji iz aplikacije: otvorena stranica, početak sesije (uređaj), greška u pregledniku.
create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  team_id bigint,
  session text,
  name text not null,
  path text,
  props jsonb,
  created_at timestamptz not null default now()
);
create index if not exists app_events_created_idx on public.app_events (created_at);
create index if not exists app_events_user_idx on public.app_events (user_id, created_at);
alter table public.app_events enable row level security;

-- Dojmovi: ocjena 1–5 i komentar.
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  team_id bigint,
  rating smallint check (rating between 1 and 5),
  message text,
  path text,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists feedback_created_idx on public.feedback (created_at desc);
alter table public.feedback enable row level security;

-- Sve brojke za dashboard u jednom pozivu.
create or replace function public.admin_analytics(p_days int default 30, p_demo boolean default false)
returns jsonb language sql stable security definer set search_path = public as $$
with
period as (
  select greatest(1, least(p_days, 365)) as d,
         now() - make_interval(days => greatest(1, least(p_days, 365))) as since,
         now() - make_interval(days => 2 * greatest(1, least(p_days, 365))) as prev_since
),
people as (
  select p.id, p.team_id, p.created_at
  from profiles p left join teams t on t.id = p.team_id
  where p_demo or coalesce(t.is_demo, false) = false
),
act as (
  select e.user_id, e.created_at as at,
         'stranica:' || coalesce(nullif(split_part(e.path, '/', 2), ''), 'pocetna') as feature
  from app_events e where e.name = 'view' and e.user_id is not null
  union all select a.user_id, a.created_at, 'trening' from attempts a
  union all select d.user_id, d.started_at, 'dnevni_kviz' from daily_plays d
  union all select s.user_id, s.started_at, 'igra:' || s.game from solo_runs s where s.duel_id is null
  union all select dp.user_id, dp.started_at, 'duel' from duel_plays dp
  union all select tp.user_id, tp.started_at, 'kviz_ekipe' from team_quiz_plays tp
  union all select tq.created_by, tq.created_at, 'kviz_ekipe_autor' from team_quizzes tq
),
a as (
  select act.* from act join people on people.id = act.user_id where act.at is not null
),
kpi as (
  select jsonb_build_object(
    'users', (select count(*) from people),
    'users_new', (select count(*) from people, period where people.created_at >= period.since),
    'users_new_prev', (select count(*) from people, period where people.created_at >= period.prev_since and people.created_at < period.since),
    'teams', (select count(*) from teams t where t.status = 'active' and (p_demo or not t.is_demo)),
    'teams_new', (select count(*) from teams t, period where t.created_at >= period.since and (p_demo or not t.is_demo)),
    'dau', (select count(distinct user_id) from a where at >= now() - interval '1 day'),
    'wau', (select count(distinct user_id) from a where at >= now() - interval '7 days'),
    'wau_prev', (select count(distinct user_id) from a where at >= now() - interval '14 days' and at < now() - interval '7 days'),
    'mau', (select count(distinct user_id) from a where at >= now() - interval '30 days'),
    'feedback_new', (select count(*) from feedback f where f.seen_at is null),
    'errors', (select count(*) from app_events e, period where e.name = 'error' and e.created_at >= period.since)
  ) as v
),
days as (
  select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'active', coalesce(x.n, 0), 'new', coalesce(y.n, 0)) order by g.day), '[]') as v
  from period,
       lateral (select generate_series((now() at time zone 'Europe/Zagreb')::date - (period.d - 1), (now() at time zone 'Europe/Zagreb')::date, interval '1 day')::date as day) g
  left join (select (at at time zone 'Europe/Zagreb')::date as day, count(distinct user_id) as n from a group by 1) x on x.day = g.day
  left join (select (created_at at time zone 'Europe/Zagreb')::date as day, count(*) as n from people group by 1) y on y.day = g.day
),
features as (
  select coalesce(jsonb_agg(jsonb_build_object('feature', f.feature, 'users', f.users, 'uses', f.uses, 'uses_prev', f.uses_prev, 'last', f.last) order by f.users desc, f.uses desc), '[]') as v
  from (
    select feature,
           count(distinct user_id) filter (where at >= period.since) as users,
           count(*) filter (where at >= period.since) as uses,
           count(*) filter (where at >= period.prev_since and at < period.since) as uses_prev,
           max(at) as last
    from a, period group by feature
  ) f where f.uses > 0 or f.uses_prev > 0
),
games as (
  select coalesce(jsonb_agg(jsonb_build_object('game', g.game, 'started', g.started, 'finished', g.finished, 'users', g.users) order by g.started desc), '[]') as v
  from (
    select s.game, count(*) as started, count(s.finished_at) as finished, count(distinct s.user_id) as users
    from solo_runs s join people on people.id = s.user_id, period
    where s.duel_id is null and s.started_at >= period.since
    group by s.game
  ) g
),
funnel as (
  select jsonb_build_object(
    'registered', count(*),
    'played', count(*) filter (where exists (select 1 from a where a.user_id = n.id and a.feature not like 'stranica:%')),
    'returned', count(*) filter (where exists (select 1 from a where a.user_id = n.id and (a.at at time zone 'Europe/Zagreb')::date > (n.created_at at time zone 'Europe/Zagreb')::date)),
    'week2', count(*) filter (where exists (select 1 from a where a.user_id = n.id and a.at >= n.created_at + interval '7 days')),
    'active7', count(*) filter (where exists (select 1 from a where a.user_id = n.id and a.at >= now() - interval '7 days'))
  ) as v
  from people n, period where n.created_at >= period.since
),
team_rows as (
  select coalesce(jsonb_agg(r order by (r->>'active7')::int desc, r->>'name'), '[]') as v
  from (
    select jsonb_build_object(
      'id', t.id, 'name', t.name, 'status', t.status, 'demo', t.is_demo, 'created', t.created_at,
      'members', (select count(*) from profiles p where p.team_id = t.id),
      'active7', (select count(distinct a.user_id) from a join profiles p on p.id = a.user_id where p.team_id = t.id and a.at >= now() - interval '7 days'),
      'last', (select max(a.at) from a join profiles p on p.id = a.user_id where p.team_id = t.id)
    ) as r
    from teams t where p_demo or not t.is_demo
  ) x
),
pages as (
  select coalesce(jsonb_agg(jsonb_build_object('path', p.path, 'views', p.views, 'users', p.users) order by p.views desc), '[]') as v
  from (
    select e.path, count(*) as views, count(distinct coalesce(e.user_id::text, e.session)) as users
    from app_events e, period where e.name = 'view' and e.created_at >= period.since
    group by e.path order by views desc limit 25
  ) p
),
devices as (
  select jsonb_build_object(
    'sessions', count(*),
    'installed', count(*) filter (where (e.props->>'standalone')::boolean),
    'mobile', count(*) filter (where (e.props->>'mobile')::boolean),
    'guests', count(*) filter (where e.user_id is null)
  ) as v
  from app_events e, period where e.name = 'session' and e.created_at >= period.since
),
errors as (
  select coalesce(jsonb_agg(jsonb_build_object('message', x.message, 'path', x.path, 'n', x.n, 'users', x.users, 'last', x.last) order by x.n desc), '[]') as v
  from (
    select e.props->>'message' as message, max(e.path) as path, count(*) as n, count(distinct coalesce(e.user_id::text, e.session)) as users, max(e.created_at) as last
    from app_events e, period where e.name = 'error' and e.created_at >= period.since
    group by 1 order by n desc limit 15
  ) x
),
fb as (
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'rating', f.rating, 'message', f.message, 'path', f.path, 'at', f.created_at, 'seen', f.seen_at is not null, 'who', p.display_name, 'team', t.name) order by f.created_at desc), '[]') as v
  from (select * from feedback order by created_at desc limit 40) f
  left join profiles p on p.id = f.user_id left join teams t on t.id = f.team_id
),
rating as (
  select jsonb_build_object('avg', round(avg(f.rating)::numeric, 1), 'n', count(f.rating)) as v
  from feedback f, period where f.created_at >= period.since
),
flags as (
  select count(*) as v from question_flags q, period where q.created_at >= period.since
)
select jsonb_build_object(
  'days', (select d from period),
  'kpi', (select v from kpi),
  'series', (select v from days),
  'features', (select v from features),
  'games', (select v from games),
  'funnel', (select v from funnel),
  'teams', (select v from team_rows),
  'pages', (select v from pages),
  'devices', (select v from devices),
  'errors', (select v from errors),
  'feedback', (select v from fb),
  'rating', (select v from rating),
  'flags', (select v from flags)
);
$$;

revoke all on function public.admin_analytics(int, boolean) from public, anon, authenticated;
grant execute on function public.admin_analytics(int, boolean) to service_role;
