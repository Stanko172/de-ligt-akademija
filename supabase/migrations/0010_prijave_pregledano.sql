-- Admin je pregledao što je AI napravio s prijavom; makni je s popisa
alter table public.question_flags add column reviewed_at timestamptz;
