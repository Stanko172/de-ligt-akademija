-- Vraća prava iz 0026: aplikacija ipak koristi korisnički klijent za trening, početnu, profil i ekipu
-- (pitanja, ponavljanja, pokušaji, prijave, profili ekipe). Bez njih te stranice nisu radile.
drop policy if exists attempts_admin on public.attempts;
drop policy if exists reviews_admin on public.reviews;
drop policy if exists flags_admin on public.question_flags;
create policy questions_read on public.questions for select to authenticated using ((status = 'active'::text) OR is_admin());
create policy attempts_write on public.attempts for insert to authenticated with check (user_id = (select auth.uid()));
create policy attempts_read on public.attempts for select to authenticated using ((user_id = (select auth.uid())) OR (select is_admin()));
create policy reviews_update on public.reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy reviews_write on public.reviews for insert to authenticated with check (user_id = (select auth.uid()));
create policy reviews_read on public.reviews for select to authenticated using ((user_id = (select auth.uid())) OR (select is_admin()) OR (user_id IN (select p.id from profiles p where p.team_id = (select my_team_id()))));
create policy flags_read on public.question_flags for select to authenticated using ((user_id = (select auth.uid())) OR (select is_admin()));
create policy flags_insert_own on public.question_flags for insert to authenticated with check (user_id = (select auth.uid()));
create policy flags_update on public.question_flags for update to authenticated using ((user_id = (select auth.uid())) OR (select is_admin())) with check ((user_id = (select auth.uid())) OR (select is_admin()));
create policy flags_delete_admin on public.question_flags for delete to authenticated using (is_admin());
create policy profiles_read on public.profiles for select to authenticated using ((id = (select auth.uid())) OR (team_id = (select my_team_id())));
