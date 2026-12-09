# Dokumentacija

| Dokument | Za što |
|---|---|
| [kako-radi.md](kako-radi.md) | Cijela aplikacija: igre, pravila, bodovanje, težina, admin, tehnika |
| [odluke.md](odluke.md) | Važne odluke i razlozi, s datumom |
| [sadrzaj-igara.md](sadrzaj-igara.md) | Upute za dodavanje sadržaja igara (za Claude chat; generira se iz `src/lib/game-content.ts`) |
| [profil-pitanja.md](profil-pitanja.md) | Ukus ekipe: kakva pitanja prolaze |

## Održavanje

Uz svaku promjenu koja mijenja pravila, igre, brojke ili ponašanje:

1. ažuriraj `kako-radi.md` (i datum „Zadnje ažurirano”);
2. ako je to odluka s razlogom, dodaj je na vrh `odluke.md` (staru ne briši, označi je kao zamijenjenu);
3. ako se mijenja format sadržaja igara, ponovno generiraj `sadrzaj-igara.md` (`npm run docs:sadrzaj`) i prepiši ga u Claude projekt.
