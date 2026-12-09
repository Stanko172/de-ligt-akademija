-- Težina sadržaja i razina igrača (Elo/Rasch) – vidi src/lib/skill.ts
alter table public.questions add column if not exists rating real;
alter table public.questions add column if not exists rating_n integer not null default 0;
alter table public.game_items add column if not exists rating real;
alter table public.game_items add column if not exists rating_n integer not null default 0;
create table if not exists public.skills (
  user_id uuid not null references public.profiles(id) on delete cascade,
  domain text not null, rating real not null default 1100, n integer not null default 0,
  updated_at timestamptz not null default now(), primary key (user_id, domain)
);
alter table public.skills enable row level security;
create table if not exists public.skill_seen (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, item_id bigint not null, created_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);
alter table public.skill_seen enable row level security;
create or replace function public.rate_answer(p_user uuid, p_domain text, p_kind text, p_item bigint, p_y real, p_fixed real default null)
returns real language plpgsql security definer set search_path = public as $$
declare
  s real; sn int; r real; rn int; e real; ks real; ki real; y real := greatest(0, least(1, p_y));
begin
  if p_fixed is null then
    insert into skill_seen (user_id, kind, item_id) values (p_user, p_kind, p_item) on conflict do nothing;
    if not found then return null; end if;
    if p_kind = 'q' then select coalesce(rating, 1000 + (coalesce(difficulty, 3) - 3) * 150), rating_n into r, rn from questions where id = p_item;
    else select coalesce(rating, 950 + (coalesce(difficulty, 2) - 2) * 150), rating_n into r, rn from game_items where id = p_item;
    end if;
    if r is null then return null; end if;
  else
    r := p_fixed; rn := 0;
  end if;
  insert into skills (user_id, domain) values (p_user, p_domain) on conflict do nothing;
  select rating, n into s, sn from skills where user_id = p_user and domain = p_domain for update;
  e := 1 / (1 + power(10, (r - s) / 400.0));
  ks := case when sn < 15 then 48 when sn < 60 then 32 else 20 end;
  update skills set rating = s + ks * (y - e), n = n + 1, updated_at = now() where user_id = p_user and domain = p_domain;
  if p_fixed is null then
    ki := greatest(6, 40 / sqrt(1 + rn / 3.0));
    if p_kind = 'q' then update questions set rating = r - ki * (y - e), rating_n = rating_n + 1 where id = p_item;
    else update game_items set rating = r - ki * (y - e), rating_n = rating_n + 1 where id = p_item;
    end if;
  end if;
  return s + ks * (y - e);
end $$;
revoke all on function public.rate_answer(uuid, text, text, bigint, real, real) from public, anon, authenticated;
grant execute on function public.rate_answer(uuid, text, text, bigint, real, real) to service_role;
