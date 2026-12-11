-- Članovi ne smiju čitati ni pisati tablice izravno (preko javnog ključa i svog tokena).
-- Aplikacija sve radi na serveru (service role); izravan pristup bi omogućio varanje:
-- čitanje svih odgovora iz baze pitanja ili upisivanje lažnih pokušaja u trening.
-- Ostaje samo pristup admina (is_admin()), koji admin stranice koriste.

drop policy if exists questions_read on public.questions;

drop policy if exists attempts_read on public.attempts;
drop policy if exists attempts_write on public.attempts;
create policy attempts_admin on public.attempts for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists reviews_read on public.reviews;
drop policy if exists reviews_write on public.reviews;
drop policy if exists reviews_update on public.reviews;
create policy reviews_admin on public.reviews for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists flags_read on public.question_flags;
drop policy if exists flags_insert_own on public.question_flags;
drop policy if exists flags_update on public.question_flags;
drop policy if exists flags_delete_admin on public.question_flags;
create policy flags_admin on public.question_flags for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists profiles_read on public.profiles;
