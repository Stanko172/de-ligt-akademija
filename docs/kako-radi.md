# Kako De Ligt Akademija radi

Pregled cijele aplikacije: što radi i po kojim pravilima. Razlozi za važne odluke su u [odluke.md](odluke.md).
Zadnje ažurirano: 11. 12. 2026. (Viša ili niža: sredina težine)

## Ukratko

Aplikacija za kviz ekipu **Ctrl Alt De Ligt** (admin: Stanko). Ima dva dijela:

1. **Učenje:** trening pitanja s ponavljanjem, praćenje napretka po temama, slijepe točke ekipe.
2. **Igra:** dnevni kviz s ligom mjeseca, mini igre (sam ili 1 na 1), dvoboji s rejtingom, ekipe i ljestvice.

Publika su **iskusni kvizaši**. Sve što je „lako” mora biti lako za znalca, ne za prosječnog navijača.

**Temeljno pravilo za AI:** ništa što AI napravi ili promijeni ne ide pred ekipu dok admin to ne pregleda i odobri. Automatski poslovi koji troše AI imaju prekidač i ne rade dok ih admin ne uključi (vidi *AI i pregled*).

Radi kao web aplikacija koja se na mobitelu doda na početni zaslon (PWA).

## Korisnici i ekipe

- Prijava je korisničkim imenom i lozinkom. Ime se u pozadini pretvara u e-mail računa preko profila.
- Lozinke koje su procurile u poznatim curenjima podataka se odbijaju (provjera preko HaveIBeenPwned, bez slanja lozinke).
- **Ekipe:** svatko pripada ekipi. Bilo tko može sam otvoriti ekipu (Prijava → „Nemaš ekipu? Napravi svoju”) i postaje njen admin. Ekipa radi **odmah**, bez čekanja odobrenja; glavni admin je može naknadno odbiti (tada njen link prestaje raditi). Zaštita od spama: najviše 20 novih ekipa u 24 sata.
- Članovi ulaze **linkom za poziv** (pozivnica): sami se registriraju i odmah su u ekipi. Tko već ima račun, linkom prelazi u novu ekipu.
- **Javi dojam:** igrač šalje ocjenu 1–5 i komentar (najviše 10 dnevno), iz Profila ili s trake „Testna faza – reci što misliš” na vrhu početne. Traku admin gasi i pali u Pregledu → Dojmovi, gdje stižu i dojmovi.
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
- **AI generator** (ručno ili tjedno ponedjeljkom ujutro, ako je prekidač uključen):
  - piše pitanja iz vijesti s weba i iz znanja;
  - svako pitanje prolazi provjeru činjenica (prvo tvrdnje, pa odluka);
  - zadnji korak je **AI urednik**: preradi ili provjeri pitanja s oznakom;
  - **sva nova pitanja su nacrti** (Baza pitanja → Nacrt). U trening idu tek kad ih admin pusti („↑ U trening”).
- **Prezentacije** (PPTX/PDF): AI izvuče pitanja, admin ih provjeri i objavi. Služe i kao materijal za AI.
- **Prijave loših pitanja:** član prijavi, pitanje se skloni iz treninga, a prijava čeka admina. Admin je riješi sam, preda AI-ju, vrati, arhivira ili izbriše pitanje. Ono što AI predloži za prijavljeno pitanje je prijedlog (vidi niže).
- **AI izmjene postojećih pitanja** (Reci AI-ju, AI obrada prijave, AI urednik): za **aktivno ili prijavljeno** pitanje AI samo napravi **prijedlog** (staro → novo, ili „makni” / „vrati u trening”). Do odobrenja ekipa vidi staro pitanje. Prijedlozi su u Bazi pitanja (filter „AI prijedlozi izmjena”) i u Prijavama, s gumbima Odobri / Odbij. Odobrena izmjena se može vratiti („Vrati staru verziju”). Odbijen prijedlog urednika znači „dobro je” i AI ga više ne predlaže. Nacrte AI smije mijenjati izravno, ali ih nikad ne pušta u trening.
- **AI pamćenje:** prijave, upute i ispravci admina postaju pravila za sve AI korake. Ima najviše 100 aktivnih pravila.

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
| ⚽ Penali | 5 pitanja, točan = gol; neriješeno → raspucavanje (najviše 5 serija, gotovo čim u istoj seriji jedan zabije, a drugi promaši). Samo 1 na 1. |
| ⏱ 60 sekundi | Nabroji što više u minuti na temu. Točno +1, netočno −1 (ne ispod 0). AI sudac provjeri na kraju. Može vlastita tema. |
| ⬆️ Viša ili niža | Je li sljedeći broj veći ili manji; 10 s po odluci, do prve greške. Težina = koliko su brojevi blizu; kreće odmah oko tvoje razine i parovi su sve bliži; par s istim brojem se ne nudi. |
| 📅 Redoslijed | 5 rundi po 4 događaja; teže = događaji bliže u vremenu. |
| 🕵️ Uljez | 10 rundi, koji od 4 ne pripada; nakon svake objašnjenje. |
| 🧩 Veze | 16 pojmova u 4 skupine, najviše 4 greške. Igra se kao ostale igre (iz Igara, koliko god puta): svaki put slagalica koju igrač još nije igrao, oko njegove razine; kad odigra sve, dobiva onu najdavnije igranu. Nema više „Veze dana” na Kvizu. |
| 🎱 Bingo | Igrači jedan po jedan na ploču 4×4 (klub, liga, reprezentacija, trofej, pozicija); 22 karte, 1 džoker. Svaka karta koja se pokaže paše u bar jedno još otvoreno polje (ako nema takve, igra završava). |
| 🔗 Lanac | Poveži dva igrača preko suigrača (isti klub ili reprezentacija u isto vrijeme); 3 runde po 2 min, kraći lanac = više bodova. |
| 🔥 Preživljavanje | Pitanja sve teža, jedan krivi = kraj. |
| 🔎 Pogodi karijeru | Klubovi se otkrivaju jedan po jedan; ranije = više bodova; 5 igrača po igri. |
| 📋 Imenuj postavu | 11 igrača u 2 minute. |

- **Uživo:** oba igrača kreću u isto vrijeme i cijelo vrijeme vide traku s protivnikovim rezultatom i stanjem (u svim igrama; kod 60 sekundi rezultat se vidi kad AI ocijeni). Raspucavanje poslije penala uživo ostaje uživo.
- Izazovi istječu nakon 7 dana. Započet a nedovršen dvoboj se tada zatvara s postojećim rezultatom.
- Poziv uživo vrijedi 2 minute (skočni prozor, obavijest i prelazak u običan izazov imaju isti rok); prije toga postaje običan izazov ako protivnik klikne „Ne sad”.
- **Letvica za novi sadržaj:** lako = ~70 % ekipe zna, srednje = ~50 %, teško = 15–30 %. Općepoznate stvari su zabranjene, a fokus su sva razdoblja od 1990. do danas (novije dublje ispod površine), kultni igrači i niže lige; Hrvati i regija otprilike četvrtina do trećina, ostalo strano (detalji u [sadrzaj-igara.md](sadrzaj-igara.md)). Sadržaj koji piše Claude u chatu admin prvo pregleda u tablici (Claude Sheets: Odluka Dodaj / Izmijeni / Odbaci + Komentar), pa se tek onda upiše.
- Sadržaj mini igara (Viša ili niža, Redoslijed, Uljez, Veze, Bingo, Lanac) je u tablici `game_items`. Kako se dodaje: [sadrzaj-igara.md](sadrzaj-igara.md). Novi sadržaj je uvijek **skica** dok ga admin ne objavi u „AI za igre”.
- Teme za 60 sekundi koje predloži AI u adminu su skice („AI prijedlozi – čekaju pregled”). Vlastite teme igrača se odobre odmah, ali ne ulaze u nasumični izbor drugima.

### Činjenice o igračima (Bingo i Lanac)

- Podaci o igračima **ne dolaze iz AI pamćenja**, nego s Wikipedije i Wikidate.
  - S engleske Wikipedije (infobox): klubovi, godine, reprezentacija, pozicija.
  - S Wikipedije (odjeljak Honours): trofeji kao igrač, bez trenerskih i bez drugih mjesta. Zlatna lopta samo s popisa dobitnika.
- **Bingo:** novi igrači iz „✦ Generiraj” se provjere **odmah nakon generiranja**. Igrače iz Claude chata provjeri Claude (otvori skrivenu adresu `/admin/ai-igre?provjeri=1`) i zajedno s adminom pregleda rezultat. U adminu nema gumba ni automatske provjere. Kad se Wikipedija i Wikidata slože oko klubova, podaci se upišu i igrač čeka objavu. Inače ide na pregled („Prihvati Wikipediju” / „Arhiviraj”). Neprovjeren igrač se ne može objaviti.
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
- **Početnu težinu** procijeni AI („koliki postotak znalaca to zna”) **kad admin to pokrene**: u kutu admin panela piše „N bez procjene težine” s gumbom **Procijeni** (vrijedi za pitanja i zapise igara iz bilo kojeg izvora). Dok procjena ne prođe, igre koriste težinu iz oznake 1–5. Poslije je odgovori igrača sami ispravljaju. Viša ili niža se ne procjenjuje (težina = razlika brojeva).
- Igre biraju sadržaj **oko tvoje razine**, s malim rasponom lakših i težih.
  - U dvobojima se bira oko prosjeka oba igrača.
  - Dnevni kviz je fiksan za sve.
- Nitko se ne pita koliko zna. Razina se određuje igranjem.
- **Donja granica u igrama:** mini igre ne biraju sadržaj s težinom ispod **900**. Ako teškog sadržaja nema dovoljno (minimum: Redoslijed 40, Uljez 25, Veze 8, Bingo 150, Lanac 10), dopune se najtežima od lakših. Lagani sadržaj ostaje u bazi, samo se ne bira. Viša ili niža nema granicu (težina = razlika brojeva).

## AI i pregled (sažetak)

| Što AI radi | Gdje završi | Tko odluči |
|---|---|---|
| Generator piše nova pitanja | Baza pitanja → Nacrt | admin: „↑ U trening” |
| Reci AI-ju / AI obrada prijave / AI urednik na aktivnom pitanju | prijedlog (Baza pitanja → AI prijedlozi, Prijave) | admin: Odobri / Odbij |
| ✦ Generiraj (AI za igre) / Claude chat za igre | AI za igre → Za pregled (skice) | admin: Objavi / Obriši |
| Bingo: podaci s Wikipedije/Wikidate (nakon AI generiranja; za chat pokreće Claude) | upiše podatke, igrač ostaje skica | admin: Objavi (ili „Prihvati Wikipediju”) |
| Teme za 60 sekundi (admin AI) | Zadaci → AI prijedlozi | admin: Objavi / Odbaci |
| Grbovi: zacrnjivanje imena na slici | pitanje ostaje nacrt | admin: „↑ U trening” |

Iznimke koje rade tijekom igre (igrač ih pokreće igrajući): AI sudac (prihvaćeni odgovor postaje varijanta pitanja), provjera Lanca i 60 sekundi, odobravanje vlastite teme za 60 sekundi.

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

- Pregled (s analitikom u karticama), Baza pitanja (sve radnje uz pitanje, „Reci AI-ju”, „Isprobaj u treningu”), Prijave, AI generator, AI pamćenje, Materijal za AI (prezentacije), Ekipe, Članovi.
- **Sadržaj igara** (izbornik Ekipa): sve igre s listama (50 po stranici), filtrima, objavom i arhivom. Svaki zapis ima Arhiviraj i Izbriši (trajno, uz potvrdu), pojedinačno i za odabrane.
- **AI za igre** (izbornik AI):
  - ✦ Generiraj s AI (igra, koliko, težina, tema);
  - **Za pregled**: skice svih igara (objavi / obriši, pojedinačno ili odabrane) i Bingo igrači na pregledu;
- **Pregled** ima kartice; razdoblje (7 / 30 / 90 dana) i uključivanje demo ekipa vrijede za sve kartice:
  - **Danas:** što čeka admina (novi dojmovi, prijave za pregled, nacrti), aktivni danas / 7 / 30 dana i novi korisnici, „Na što paziti” (automatski zaključci: pad aktivnih, novi koji ne igraju ili se ne vraćaju, mini igre koje se dovrše < 70 %, dijelovi koje gotovo nitko ne koristi, greške, niska ocjena), graf aktivnih po danu, sadržaj i AI (pitanja u treningu, AI pravila, zadnji generator);
  - **Korištenje:** što se koristi (igrača, korištenja, usporedba s prethodnim razdobljem, zadnje korištenje), mini igre (započete / dovršene), novi korisnici (registracija → prva igra → povratak drugi dan → nakon tjedan dana → aktivni sada);
  - **Ekipe:** članova, aktivnih 7 dana, zadnja aktivnost, oznaka demo;
  - **Dojmovi:** ocjena testera, prekidač trake „Testna faza”, popis dojmova (označi pročitano), broj prijava pitanja;
  - **Tehnika:** greške u pregledniku, uređaji (instalirana aplikacija, mobitel, gosti), najotvaranije stranice.
  - **Demo ekipe** (unesene za izgled ljestvica, nitko se nije prijavio) ne ulaze u brojke osim ako ih admin uključi; oznaka se mijenja u kartici Ekipe.
- **Što se bilježi:** otvorene stranice (adrese bez id-eva), početak sesije (instalirana aplikacija da/ne, mobitel da/ne) i greške u pregledniku – u našoj bazi (`app_events`), bez kolačića i vanjskih servisa. Admin stranice se ne bilježe. Ostalo (igre, trening, kviz, dueli) dolazi iz tablica koje aplikacija ionako ima. Događaji stariji od 180 dana se brišu.
- Brojke uz izbornik: Pregled = nepročitani dojmovi; Baza pitanja = nacrti + AI prijedlozi; AI za igre = skice igara.
- Sadržaj uglavnom dodaje **Claudeov chat izravno u bazu** po uputama iz [sadrzaj-igara.md](sadrzaj-igara.md). Upute su i u Claude projektu.

## Automatski poslovi

| Kad | Što |
|---|---|
| Ponedjeljak 4:00 (+ nastavci do 7:00) | AI generator pitanja – **samo ako je uključen prekidač** u AI generatoru |
| Svaki dan 18:00 | Večernji podsjetnik (bez AI-ja) i brisanje događaja analitike starijih od 180 dana |

Nijedan zakazani posao koji troši AI ne radi bez uključenog prekidača. Procjenu težine novog sadržaja admin pokreće gumbom „Procijeni” u kutu admin panela. Bingo provjera ide samo nakon AI generiranja ili kad je Claude pokrene za igrače iz chata.

Vrijeme je UTC.

## Tehnika

- **Stack:**
  - Next.js 15 (App Router, server actions);
  - Supabase (Postgres, prijava, pravila pristupa), projekt `mgtsxzhtijejmppmqcsg`;
  - Vercel (regija dub1), projekt `de-ligt-akademija`;
  - Anthropic API za AI.
- Repo: `github.com/Stanko172/de-ligt-akademija`. Push na `main` se sam objavljuje (oko 2 min).
- **Baza:** migracije su u `supabase/migrations/` (redom). Prava pristupa su izričita za `authenticated` i `service_role`. Pitanja (s odgovorima) član nikad ne čita izravno, nego samo preko servera; u igrama se odgovori ne šalju pregledniku dok igrač ne odgovori.
- **Tajne** (ključevi, CRON_SECRET, VAPID) su samo u Vercelu. Nikad se ne pišu u kod, chat ni dokumente.
- **Važne datoteke u `src/lib/`:**

| Područje | Datoteke |
|---|---|
| Provjera odgovora | `answers.ts` (slojevi 1–4), `judge.ts` (AI sudac) |
| Trening | `srs.ts` (ponavljanje), `daily.ts` (izbor treninga), `progress.ts` (napredak) |
| Pitanja i AI | `generate.ts`, `factcheck.ts`, `editor.ts`, `rewrite.ts`, `proposals.ts` (AI prijedlozi i odobravanje), `learning.ts` (AI pamćenje), `extract.ts` (prezentacije) |
| Težina i razina | `skill.ts` (Elo/Rasch), `calibrate.ts` (AI procjena, Bingo provjera), `settings.ts` (prekidač generatora) |
| Igre | `games.ts` (katalog), `duels.ts`, `solo.ts`, `minigames.ts`, `game-content.ts` (formati sadržaja), `bingo.ts` |
| Činjenice o igračima | `wiki.ts`, `player-facts.ts` |
| Bodovanje | `league.ts` (liga), `xp.ts`, `rating.ts` (Elo dvoboja) |
| Obavijesti | `notify.ts`, `push.ts` |

- Testovi: `npm test` (provjera odgovora, raspored, liga, XP, rejting, razina).
