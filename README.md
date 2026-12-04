# De Ligt Akademija

Aplikacija za trening kviz ekipe **Ctrl Alt De Ligt**. Služi za učenje, ne za natjecanje: nema rang lista, samo napredak po temama.

## Što radi (prva verzija)

- **Prijava** korisničkim imenom i lozinkom koje daje admin. Pri prvoj prijavi član postavlja svoju lozinku.
- **Dnevni trening** od 10 pitanja. Biraju se pitanja kojima je došao rok, slabije i dodijeljene teme te najnovija pitanja.
  - Ocjene Nisam, Napola i Znao pomiču raspored ponavljanja (sutra / 2 dana / 7 dana / 3 tjedna / naučeno).
- **Provjera upisanog odgovora**:
  - ignoriraju se kvačice i velika slova;
  - prihvaćaju se dopuštene varijante;
  - dovoljno je prezime;
  - tipfeleri se toleriraju;
  - sporne slučajeve presuđuje AI sudac.
  - Ono što AI prihvati postaje nova varijanta.
- **Ciljani trening** po temi.
- **Profil**: tjedni pregled, teme s razinama (Jak / Solidno / Za učenje) i "još X točnih do razine".
- **Ekipa**: slijepe točke i tko je jak u čemu.
- **Kviz**: admin zakazuje kviz, članovi potvrđuju dolazak (Dolazim / Možda / Ne mogu + razlog).
- **Upravljanje (admin)**:
  - pregled;
  - zakazivanje kviza;
  - upload prezentacije (PPTX/PDF): AI izvuče pitanja, admin ih provjeri i objavi;
  - baza pitanja;
  - članovi (dodavanje, reset lozinke, dodijeljene teme);
  - AI odluke (ispravljanje suca).

Stiže poslije: simulacija, preživljavanje, brza runda, duel, pitanje dana, radar vijesti, generiranje pitanja, obavijesti na mobitel.

## Postavljanje (jednom, ~20 minuta)

Trebaju ti besplatni računi na **GitHubu**, **Supabaseu** i **Vercelu** te API ključ na **console.anthropic.com**.

1. **GitHub**: napravi novi privatni repozitorij `de-ligt-akademija` i pošalji kod u njega.
2. **Supabase**: New project. Za regiju odaberi Frankfurt (eu-central-1).
   - U **SQL Editor** zalijepi i pokreni `supabase/migrations/0001_init.sql`, zatim `supabase/seed.sql` (78 ocijenjenih pitanja).
   - **Authentication → Sign In / Providers → Email**: isključi "Confirm email". Isključi i "Allow new users to sign up", jer članove dodaje samo admin.
   - **Project Settings → API**: kopiraj `URL`, `anon` ključ i `service_role` ključ.
3. **Lokalno** (za prvog admina):
   ```bash
   cp .env.example .env.local   # upiši ključeve
   npm install
   npm run create-admin -- stanko "Stanko" neka-lozinka
   ```
4. **Vercel**: Add New → Project → odaberi repozitorij.
   - U **Environment Variables** upiši isto što i u `.env.local`.
   - Deploy. Dobiješ link koji šalješ ekipi.
5. Prijavi se kao admin i u **Upravljanje → Članovi** dodaj ekipu. Svakome pošalji korisničko ime i privremenu lozinku.

Na mobitelu: otvori link u Safariju ili Chromeu i odaberi **Dodaj na početni zaslon**. Aplikacija se tada otvara kao prava.

## Razvoj

```bash
npm run dev     # http://localhost:3000
npm test        # provjera odgovora, raspored, napredak
npm run build
```

Važne datoteke:

- `src/lib/answers.ts`: provjera odgovora (slojevi 1–4).
- `src/lib/judge.ts`: AI sudac (sloj 5).
- `src/lib/srs.ts`: raspored ponavljanja.
- `src/lib/daily.ts`: izbor dnevnog treninga (uključujući timsku logiku).
- `src/lib/progress.ts`: razine i postoci po temama.
- `src/lib/extract.ts`: čitanje PPTX/PDF prezentacija.
- `supabase/migrations/`: baza i pravila pristupa.

## Trošak

Supabase i Vercel su besplatni za ovoliku ekipu. AI za suca i čitanje prezentacija košta otprilike par eura mjesečno.
