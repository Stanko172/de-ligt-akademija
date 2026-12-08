-- Web push obavijesti
create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;

alter table public.profiles add column notify jsonb not null default '{}'::jsonb;

create table public.notification_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  ref text not null default '',
  sent_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index notification_log_user_sent on public.notification_log(user_id, sent_at);
alter table public.notification_log enable row level security;
