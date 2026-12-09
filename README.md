# De Ligt Akademija

Aplikacija za kviz ekipu **Ctrl Alt De Ligt**: trening pitanja s ponavljanjem, dnevni kviz s ligom mjeseca, mini igre (sam ili 1 na 1), dvoboji, ekipe i ljestvice.

Uživo: https://de-ligt-akademija.vercel.app

## Dokumentacija

- [docs/kako-radi.md](docs/kako-radi.md): kako cijela aplikacija radi (igre, pravila, bodovanje, težina, admin, tehnika)
- [docs/odluke.md](docs/odluke.md): važne odluke i razlozi
- [docs/sadrzaj-igara.md](docs/sadrzaj-igara.md): kako dodavati sadržaj igara
- [docs/profil-pitanja.md](docs/profil-pitanja.md): ukus ekipe za pitanja

## Razvoj

```bash
npm run dev            # http://localhost:3000
npm test               # testovi
npm run build
npm run docs:sadrzaj   # ponovno generira docs/sadrzaj-igara.md
```

- Push na `main` se sam objavljuje na Vercelu (oko 2 min).
- Promjene baze idu kao nova datoteka u `supabase/migrations/` (redom, `00NN_opis.sql`).

## Postavljanje od nule

Trebaju računi na GitHubu, Supabaseu i Vercelu te API ključ na console.anthropic.com.

1. **Supabase**: novi projekt (regija Frankfurt).
   - Pokreni redom sve datoteke iz `supabase/migrations/`.
   - U **Authentication → Email** isključi „Confirm email” i „Allow new users to sign up”.
2. **Lokalno**: `cp .env.example .env.local`, upiši ključeve, `npm install`, pa `npm run create-admin -- korisnik "Ime" lozinka`.
3. **Vercel**: novi projekt iz repozitorija.
   - U Environment Variables upiši isto što i u `.env.local`, plus `CRON_SECRET` i VAPID ključeve za obavijesti.
   - Pokreni deploy.

Tajne se upisuju samo u Vercel i `.env.local`, nikad u kod ili dokumente.

## Trošak

Supabase i Vercel su besplatni za ovoliku ekipu. AI (sudac, generator, provjere) je ograničen limitima i košta par eura mjesečno.
