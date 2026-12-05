-- Postava: {"title": "...", "formation": "4-4-2", "players": [{"name": "...", "hidden": true}]} (vratar prvi, pa redovi od obrane prema napadu)
alter table public.questions add column lineup jsonb;

-- jednostavno micanje kvačica bez extensiona unaccent
create or replace function public.unaccent_free(t text) returns text
language sql immutable
as $$ select translate(coalesce(t, ''), 'čćžšđČĆŽŠĐáàäâãåéèëêíìïîóòöôõúùüûñçÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇ', 'cczsdCCZSDaaaaaaeeeeiiiiooooouuuuncAAAAEEEEIIIIOOOOUUUUNC') $$;

-- Duplikati: najsličnija postojeća pitanja (trigram sličnost teksta) i ima li isti odgovor
create or replace function public.similar_questions(p_prompt text, p_answer text)
returns table (id bigint, prompt text, answer text, sim real, same_answer boolean)
language sql stable
set search_path = public, extensions
as $$
  select q.id, q.prompt, q.answer, extensions.similarity(q.prompt, p_prompt) as sim,
         lower(unaccent_free(q.answer)) = lower(unaccent_free(p_answer)) as same_answer
  from public.questions q
  where q.status in ('active', 'draft', 'flagged')
    and (q.prompt operator(extensions.%) p_prompt or lower(unaccent_free(q.answer)) = lower(unaccent_free(p_answer)))
  order by extensions.similarity(q.prompt, p_prompt) desc
  limit 5
$$;

revoke execute on function public.similar_questions(text, text) from public, anon, authenticated;
grant execute on function public.similar_questions(text, text) to service_role;
