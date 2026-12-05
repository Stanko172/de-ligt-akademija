-- Novi Supabase projekti tablicama ne daju prava automatski.
-- Prava za aplikaciju (RLS i dalje odlučuje koje retke tko vidi). anon ne dobiva ništa.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
