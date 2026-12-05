-- Tema "Navijačka scena" izbačena iz aplikacije
update public.questions set status = 'archived' where topics = array['Navijačka scena'];
update public.questions set topics = array_remove(topics, 'Navijačka scena') where 'Navijačka scena' = any(topics);
update public.questions set topics = array['Povijest'] where topics = '{}' and status = 'archived';
update public.profiles set focus_topics = array_remove(focus_topics, 'Navijačka scena') where 'Navijačka scena' = any(focus_topics);
