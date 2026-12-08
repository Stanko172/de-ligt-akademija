-- XP se dodjeljuje sa servera (service_role) preko award_xp
grant execute on function public.award_xp(uuid, bigint, text, integer, text, integer) to service_role;
