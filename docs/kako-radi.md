# Kako De Ligt Akademija radi

Pregled cijele aplikacije: što radi i po kojim pravilima. Razlozi za važne odluke su u [odluke.md](odluke.md).
Zadnje ažurirano: 9. 12. 2026.

## Ukratko

Aplikacija za kviz ekipu **Ctrl Alt De Ligt** (admin: Stanko). Ima dva dijela:

1. **Učenje:** trening pitanja s ponavljanjem, praćenje napretka po temama, slijepe točke ekipe.
2. **Igra:** dnevni kviz s ligom mjeseca, mini igre (sam ili 1 na 1), dvoboji s rejtingom, ekipe i ljestvice.

Publika su **iskusni kvizaši**. Sve što je „lako” mora biti lako za znalca, ne za prosječnog navijača.

Radi kao web aplikacija koja se na mobitelu doda na početni zaslon (PWA).

## Korisnici i ekipe

- Prijava je korisničkim imenom i lozinkom. Ime se u pozadini pretvara u e-mail računa preko profila.
- Lozinke koje su procurile u poznatim curenjima podataka se odbijaju (provjera preko HaveIBeenPwned, bez slanja lozinke).
- **Ekipe:** svatko pripada ekipi. Nova ekipa se može otvoriti, a članovi se pozivaju linkom (pozivnica).
- Admin dodaje članove, resetira lozinke i dodjeljuje teme za učenje.

## Trening (učenje)

- **Dnevni trening** ima 10 pitanja. Biraju se pitanja kojima je došao rok, slabije i dodijeljene teme i nova pitanja. Vrste i teme se miješaju.
- Bira se i oko razine igrača (vidi *Težina i razina*): neviđena pitanja blizu tvoje razine.
- **Ponavljanje:** aplikacija sama ocijeni odgovor, igrač se ne ocjenjuje sam.
  - Netočno: pitanje se vraća sutra.
  - Napola točno: za 2 dana.
  - Točno prvi put: za 7 dana.
  - Točno drugi put zaredom: **naučeno**, više se ne prikazuje. Broj naučenih samo raste.
- **Ciljani trening** po temi ili po vrsti pitanja.
- Na kraju je pregled svih pitanja s linkom na izvor.

### Provjera upisanog odgovora (5 slojeva)

1. Normalizacija: mala slova, bez kvačica i interpunkcije.
2. Dopuštene varijante odgovora.
3. Dovoljno je prezime (osim ako pitanje traži puno ime).
4. Tolerancija na tipfelere. Kratki odgovori i brojevi moraju biti točni.
5. **AI sudac** za sporne slučajeve. Ono što AI prihvati postaje nova dopuštena varijanta.

## Pitanja

- **Teme**, npr. Domaći nogomet (uključuje BiH) i Reprezentacije (samo Hrvatska). Navijačka scena je izbačena.
- **Vrste:** otvoreno, ABC, nabrajanje, Damoklov mač, asocijacija 4×4, karijera (iz Wikipedia infoboxa), postava (s brojevima dresova, 2–3 skrivena igrača), slika (grbovi i stadioni).
- **Profil pitanja** ([profil-pitanja.md](profil-pitanja.md)): ukus ekipe izveden iz ocjena stvarnih setova. AI ga koristi kad piše i bira pitanja.
- **AI generator** (tjedno, ponedjeljkom ujutro; može se isključiti prekidačem):
  - piše pitanja iz vijesti s weba i iz znanja;
  - svako pitanje prolazi provjeru činjenica (prvo tvrdnje, pa odluka);
  - zadnji korak je **AI urednik**: preradi, provjeri ili makne pitanja s oznakom;
  - sumnjiva pitanja ne ulaze u trening.
- **Prezentacije** (PPTX/PDF): AI izvuče pitanja, admin ih provjeri i objavi. Služe i kao materijal za AI.
- **Prijave loših pitanja:** član prijavi, prijava čeka admina. Admin je riješi sam, preda AI-ju, vrati, arhivira ili izbriše pitanje.
- **AI pamćenje:** prijave, upute i ispravci admina postaju pravila za sve AI korake. Ima najviše 70 aktivnih pravila.

## Kviz i liga

- **Dnevni kviz:** isti za sve, isti redoslijed pitanja, za fer usporedbu. Težina je fiksna, oko tipičnog iskusnog kvizaša.
- **Liga mjeseca:**
  - bodovi po plasmanu dana kao u F1, a svatko tko odigra dobije barem 1;
  - računa se 20 najboljih dana;
  - zadnja 3 dana u mjesecu nose dvostruko;
  - pobjednik je **kapetan** idući mjesec.
- **Kvizovi ekipe / zajednice:** član sastavi kviz (do 15 pitanja; otvoreno, ABC, nabrajanje, slika) i objavi ga za ekipu ili javno, najviše 3 tjedno.
  - Javni kvizovi imaju biblioteku, ocjene, prijave (automatsko skrivanje) i ljestvicu.
- Admin zakazuje kviz ekipe uživo, a članovi potvrđuju dolazak (Dolazim / Možda / Ne mogu + razlog).

## Igre

Sve igre se igraju **sam** ili **1 na 1** (izazov ili uživo kad je suigrač online).

| Igra | Ukratko |
|---|---|
| ⚽ Penali | 5 pitanja, točan = gol; neriješeno → raspucavanje (5). Samo 1 na 1. |
| ⏱ 60 sekundi | Nabroji što više u minuti na temu. Točno +1, netočno −1 (ne ispod 0). AI sudac provjeri na kraju. Može vlastita tema. |
| ⬆️ Viša ili niža | Je li sljedeći broj veći ili manji; 15 s po odluci, do prve greške. Težina = koliko su brojevi blizu. |
| 📅 Redoslijed | 5 rundi po 4 događaja; teže = događaji bliže u vremenu. |
| 🕵️ Uljez | 10 rundi, koji od 4 ne pripada; nakon svake objašnjenje. |
| 🧩 Veze | 16 pojmova u 4 skupine, najviše 4 greške. Solo: ista slagalica za sve taj dan. |
| 🎱 Bingo | Igrači jedan po jedan na ploču 4×4 (klub, liga, reprezentacija, trofej, pozicija); 22 karte, 1 džoker. |
| 🔗 Lanac | Poveži dva igrača preko suigrača (isti klub ili reprezentacija u isto vrijeme); 3 runde po 2 min, kraći lanac = više bodova. |
| 🔥 Preživljavanje | Pitanja sve teža, jedan krivi = kraj. |
| 🔎 Pogodi karijeru | Klubovi se otkrivaju jedan po jedan; ranije = više bodova; 5 igrača po igri. |
| 📋 Imenuj postavu | 11 igrača u 2 minute. |

- Izazovi istječu nakon 7 dana. Započet a nedovršen dvoboj se tada zatvara s postojećim rezultatom.
- Poziv uživo bez odaziva postaje običan izazov nakon 3 min (ili kad protivnik klikne „Ne sad”).
- Sadržaj mini igara (Viša ili niža, Redoslijed, Uljez, Veze, Bingo, Lanac) je u tablici `game_items`. Kako se dodaje: [sadrzaj-igara.md](sadrzaj-igara.md).

### Činjenice o igračima (Bingo i Lanac)

- Podaci o igračima **ne dolaze iz AI pamćenja**, nego s Wikipedije i Wikidate.
  - S engleske Wikipedije (infobox): klubovi, godine, reprezentacija, pozicija.
  - S Wikipedije (odjeljak Honours): trofeji kao igrač, bez trenerskih i bez drugih mjesta. Zlatna lopta samo s popisa dobitnika.
- **Bingo:** igrač ulazi u igru tek kad se Wikipedija i Wikidata slože oko klubova. Inače ide adminu na pregled („Prihvati Wikipediju” / „Arhiviraj”).
  - Zaštita od imenjaka: uz igrača se pamti očekivana reprezentacija. Ako članak kaže drugu, igrač ide na pregled.
  - Za imenjake se upisuje točan naslov članka (`wiki`).
- **Lanac:** suigrači se provjeravaju po godinama u istom klubu ili reprezentaciji (preklapanje). AI odlučuje samo kad Wikipedija ne zna ili je granična godina. Presude se pamte.
- Podaci se čuvaju lokalno (`player_wiki`, 7 dana). Klubovi koji nisu na našem popisu se jednom razvrstaju po državi i ligi i zapamte (`club_map`).
- Kategorija „Igrao u SAD-u / Kanadi” uključuje MLS i starije lige (NASL, USL).

## Težina i razina

- Svaki igrač ima **razinu po vrsti igre** (kviz, Viša ili niža, Redoslijed, Uljez, Veze, Bingo, Lanac).
- Svako pitanje i svaki sadržaj ima **rejting težine**.
- Model je Elo/Rasch: šansa za točan odgovor ovisi o razlici razine i težine. 1100 = tipičan iskusni kvizaš.
- Nakon odgovora se pomiču i razina igrača i težina pitanja, ali samo kod **prvog susreta** s tim pitanjem.
- **Početnu težinu** procijeni AI („koliki postotak znalaca to zna”). Poslije je odgovori igrača sami ispravljaju.
- Igre biraju sadržaj **oko tvoje razine**, s malim rasponom lakših i težih.
  - U dvobojima se bira oko prosjeka oba igrača.
  - Dnevni kviz je fiksan za sve.
- Nitko se ne pita koliko zna. Razina se određuje igranjem.

## XP, rejting, ljestvice

- **XP** se dobiva za sve što radiš. Razine: Junior → Rezerva (200) → Prvotimac (600) → Zvijezda kluba (1500) → Reprezentativac (3000) → Legenda (6000), pa zvjezdica svakih 3000. **Igrač tjedna** u ekipi.
- XP je odvojen od bodova lige.
- **Rejting dvoboja** (Elo): start 1000, novi igrači se brže pomiču (prvih 10). Protiv istog protivnika broje se samo 2 dvoboja dnevno.
- **Ljestvice:** rejting (svi igrači aplikacije, tvoje mjesto), top 5 ekipa (barem 3 člana), rekorderi po igrama u ekipi.
- **Šesterokut** igrača s OVR-om u profilu i usporedba sa suigračem.

## Obavijesti (web push)

- Sve su **isključene** dok ih korisnik sam ne uključi. Pitanje za uključivanje dolazi u pravom trenutku.
- Vrste: izazovi, rezultati dvoboja, večernji podsjetnik na dnevni kviz, niz u opasnosti.
- Šalje se najviše 2 dnevno i ništa od 22 do 8 h.

## Limiti

Limiti postoje samo na igrama koje troše AI. Ostalo je neograničeno.

- 60 sekundi: 10 igara dnevno.
- Vlastite teme za 60 sekundi: 5 dnevno. Ne ulaze u nasumični izbor drugima.
- Lanac: 10 igara dnevno.
- Kočnice troška postoje i na slikama, AI provjeri i otvaranju računa.

## Admin (Upravljanje)

- Pregled, Baza pitanja (sve radnje uz pitanje, „Reci AI-ju”, „Isprobaj u treningu”), Prijave, AI generator, AI pamćenje, Materijal za AI (prezentacije), Ekipe, Članovi.
- **Sadržaj igara:**
  - liste sa stranicama (50 po stranici), filtri, skice i objava;
  - „Kopiraj zadatak za Claude” i „AI ovdje”;
  - procjena težine;
  - provjera Bingo igrača s Wikipedije.
- Sadržaj uglavnom dodaje **Claudeov chat izravno u bazu** po uputama iz [sadrzaj-igara.md](sadrzaj-igara.md). Upute su i u Claude projektu.

## Automatski poslovi

| Kad | Što |
|---|---|
| Ponedjeljak 4:00 (+ nastavci do 7:00) | AI generator pitanja (tjedno punjenje) |
| Svaki dan 18:00 | Večernji podsjetnik; procjena težine novog sadržaja (6 serija); provjera novih Bingo igrača (6 × 5) |

Vrijeme je UTC.

## Tehnika

- **Stack:**
  - Next.js 15 (App Router, server actions);
  - Supabase (Postgres, prijava, pravila pristupa), projekt `mgtsxzhtijejmppmqcsg`;
  - Vercel (regija dub1), projekt `de-ligt-akademija`;
  - Anthropic API za AI.
- Repo: `github.com/Stanko172/de-ligt-akademija`. Push na `main` se sam objavljuje (oko 2 min).
- **Baza:** migracije su u `supabase/migrations/` (redom). Prava pristupa su izričita za `authenticated` i `service_role`.
- **Tajne** (ključevi, CRON_SECRET, VAPID) su samo u Vercelu. Nikad se ne pišu u kod, chat ni dokumente.
- **Važne datoteke u `src/lib/`:**

| Područje | Datoteke |
|---|---|
| Provjera odgovora | `answers.ts` (slojevi 1–4), `judge.ts` (AI sudac) |
| Trening | `srs.ts` (ponavljanje), `daily.ts` (izbor treninga), `progress.ts` (napredak) |
| Pitanja i AI | `generate.ts`, `factcheck.ts`, `editor.ts`, `learning.ts` (AI pamćenje), `extract.ts` (prezentacije) |
| Težina i razina | `skill.ts` (Elo/Rasch), `calibrate.ts` (AI procjena, Bingo provjera) |
| Igre | `games.ts` (katalog), `duels.ts`, `solo.ts`, `minigames.ts`, `game-content.ts` (formati sadržaja), `bingo.ts` |
| Činjenice o igračima | `wiki.ts`, `player-facts.ts` |
| Bodovanje | `league.ts` (liga), `xp.ts`, `rating.ts` (Elo dvoboja) |
| Obavijesti | `notify.ts`, `push.ts` |

- Testovi: `npm test` (provjera odgovora, raspored, liga, XP, rejting, razina).
