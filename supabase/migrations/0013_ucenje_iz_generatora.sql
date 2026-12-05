-- Generator uči i iz vlastitih ishoda: provjera činjenica (izbačeno/ispravljeno) i AI urednik (prerađeno/maknuto)
alter table public.ai_feedback drop constraint ai_feedback_source_check;
alter table public.ai_feedback add constraint ai_feedback_source_check check (source in ('flag', 'admin_ai', 'admin_edit', 'admin_remove', 'ai_factcheck', 'ai_editor'));
