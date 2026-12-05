-- Pitanja znaju iz kojeg su pokretanja generatora došla
alter table public.questions add column generation_run_id bigint references public.generation_runs (id) on delete set null;
create index questions_generation_run_idx on public.questions (generation_run_id);

-- Zadnja verzija prije AI izmjene, za "Vrati staru verziju"
alter table public.questions add column previous_version jsonb;

-- Što je AI napravio s prijavom: {"action": "rewrite"|"archive"|"keep", "note": "…", "at": "…"}
alter table public.question_flags add column ai_action jsonb;
