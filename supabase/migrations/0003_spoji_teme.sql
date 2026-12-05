-- Teme: "Domaći nogomet" pokriva Hrvatsku i BiH (uključujući reprezentaciju BiH),
-- "Reprezentacije" je samo reprezentacija Hrvatske.
update public.questions set topics = (
  select array_agg(distinct x order by x) from unnest(
    array_replace(array_replace(topics, 'Domaći nogomet (BiH)', 'Domaći nogomet'), 'Reprezentacije (BiH)', 'Domaći nogomet')
  ) x)
where topics && array['Domaći nogomet (BiH)', 'Reprezentacije (BiH)'];

update public.profiles set focus_topics = coalesce((
  select array_agg(distinct x) from unnest(
    array_replace(array_replace(focus_topics, 'Domaći nogomet (BiH)', 'Domaći nogomet'), 'Reprezentacije (BiH)', 'Domaći nogomet')
  ) x), '{}')
where focus_topics && array['Domaći nogomet (BiH)', 'Reprezentacije (BiH)'];
