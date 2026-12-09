-- AI ne mijenja aktivna pitanja izravno: izmjena se sprema kao prijedlog koji admin odobri ili odbije.
alter table public.questions add column if not exists pending_edit jsonb;
create index if not exists questions_pending_edit_idx on public.questions ((pending_edit is not null)) where pending_edit is not null;
