-- Odgovori iz baze pitanja ne smiju biti dostupni članu izravno (javni ključ + njegov token),
-- inače se mogu pročitati odgovori za penale, dnevni kviz i dvoboje.
-- Trening i početna sada čitaju pitanja preko servera (service role), pa članu pravo čitanja ne treba.
drop policy if exists questions_read on public.questions;
