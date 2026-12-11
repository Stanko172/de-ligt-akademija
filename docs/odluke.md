# Važne odluke

Popis odluka koje oblikuju aplikaciju: **što** je odlučeno i **zašto**. Najnovije su na vrhu.
Kad se odluka promijeni, stara se ne briše: označi se kao zamijenjena i doda se nova.

---

## 11. 12. 2026.

**Viša ili niža: sredina.** Nakon pooštravanja bila je preteška (parovi odmah preblizu, čista sreća). Rampa sad kreće 250 ispod razine igrača i do 25. para raste do 150 iznad (zamjenjuje „kreće oko razine” niže).

**Bingo bez mrtvih karata.** Prije je 6 od 22 karte bilo nasumično pa su se pojavljivali igrači koji ne pašu nigdje (npr. Kurányi uz ploču bez Njemačke/Schalkea), što je izgledalo kao greška. Sad svaka karta u špilu paše u bar jedno polje ploče, a sljedeća karta se uvijek bira tako da paše u neko još otvoreno polje. Ako takve više nema, igra završava.

**Viša ili niža teža.** Bila je prelagana: kategorije s malim brojevima (naslovi LP, Zlatne lopte, naslovi SP) imale su puno jednakih (jednako je uvijek točno) i općepoznate brojke. Te kategorije se arhiviraju; dolaze kapaciteti stadiona, golovi dobitnika Zlatne kopačke, golovi za reprezentaciju (umirovljeni) i više Hrvata. Igra kreće oko razine igrača (ne 250 ispod), par s istim brojem se ne nudi, 10 s po odluci (umjesto 15). Iznosi transfera i dalje ne (izvori se ne slažu).

**AI procjena težine se pokreće gumbom, ne sama.** Admin želi sam odlučiti kad AI radi (zamjenjuje automatsko pokretanje čim je admin u panelu).

**Uživo = vidiš protivnika.** Traka s protivnikovim rezultatom bila je samo u penalima; bez nje „uživo” u ostalim igrama nema smisla. Sad je u svim igrama.

**Raspucavanje završava čim je odlučeno** (kao na terenu), a ne nakon obaveznih 5 serija.

**Kašnjenje odgovora iza osvježavanja trake (0,2–1 s) ostaje** – ne utječe na bodove ni rok.

**Članovi ne mogu izravno čitati tablicu pitanja (odgovore).**
QA pregled: s javnim ključem i svojim tokenom član je mogao pročitati sve odgovore i tako varati u penalima, dnevnom kvizu i dvobojima. Trening i početna sad čitaju pitanja preko servera, a pravo čitanja je ukinuto (migracija 0028). Prvi pokušaj (0026) ukinuo je i ostala prava, ali ih trening, početna, profil i ekipa koriste, pa su vraćena (0027).

**Poziv uživo vrijedi 2 minute svugdje.**
Skočni prozor je trajao 60 s, obavijest je govorila 2 minute, a prelazak u običan izazov je bio nakon 3 minute – zbunjujuće.

**AI sudac i u dvobojima pamti prihvaćene odgovore.** Admin je odlučio da ostane kako je.

## 9. 12. 2026.

**Kreće se od nule: obrisani svi testni korisnici i njihova aktivnost.**
Seedani profili, demo ekipe i njihova igra (odgovori, dueli, XP, ocjene, prijave, ekipni kvizovi) iskrivljivali su statistiku i ljestvice. Ostali su samo admin Stanko (resetiran: XP 0, rejting 1000) i njegova ekipa. Sadržaj (pitanja, mini igre, AI pamćenje, dnevni kvizovi) ostaje. Kopija obrisanog je u shemi `reset_backup_20261209`.

**AI pamćenje: najviše 100 pravila (umjesto 70).**
Admin s puno ručnih tura sadržaja skuplja više pravila nego što 70 mjesta drži; 100 i dalje drži upute kratkima.

**Asocijacija: 2–3 jasna kluba + 1–2 igre riječi.**
Admin nije zadovoljan asocijacijama: stupci su bili samo klubovi ili statističke odrednice („najbrži gol Hrvatske”). Kao na pub kvizu: 2–3 stupca su klubovi i moraju se dati pogoditi (klubova je malo, nije Karijera), a 1–2 stupca su bočna veza koju ekipa zna ili može pogoditi: igra riječi na ime iz svakodnevice ili pop-kulture (Zec ← šuma, Santa Cruz ← križ, Mac Allister ← „Sam u kući”) ili općepoznata priča ili nadimak (Pršo ← automehaničar, Kanu ← srce, Zamorano ← plus, Hagi ← Karpati). Nišne trivijalnosti („Super Bosko”, „Das Phantom”) ne. Zapisano u upute AI generatoru i u AI pamćenje.

**Veze kao ostale igre, bez slagalice dana.** *(zamjenjuje „Veze dana” na Kvizu: jedna slagalica dnevno, ista za sve)*
Admin želi da se Veze mogu igrati koliko god puta, kao ostale igre. Igrač dobiva slagalicu koju još nije igrao (i u dvoboju izazivač); kad ih sve odigra, kreće od najdavnije igrane. Slagalica treba barem 100+ da se ne ponavljaju prebrzo – dodaju se kasnije.

**Nove ekipe rade odmah, bez odobrenja.** *(zamjenjuje raniju praksu da nova ekipa čeka odobrenje glavnog admina)*
Kolege s kvizova testiraju aplikaciju sa svojim ekipama; čekanje na odobrenje blokiralo bi link za poziv. Admin ekipu može naknadno odbiti, a broj novih ekipa je ograničen (20 u 24 sata) protiv spama.

**Vlastita analitika umjesto vanjskog servisa.**
Za praćenje što ljudi koriste dovoljno je ono što baza već ima (igre, trening, kviz, dueli) plus mali zapis posjeta stranicama i grešaka. Bez kolačića i trećih strana – nema banera za privatnost, a podaci ostaju kod nas. Demo ekipe se isključuju da ne iskrivljuju brojke.

**Dojmovi iz same aplikacije.**
Testeri najlakše kažu što ne valja odmah u aplikaciji: „Javi dojam” u Profilu i kao traka na vrhu početne dok traje testna faza (admin je gasi prekidačem, bez promjene koda). Dojmovi stižu u Pregled (kartica Dojmovi) s oznakom nepročitano.

**Analitika u Pregledu, u karticama.** *(zamjenjuje zasebnu stavku „Analitika” u izborniku)*
Admin ne želi još jednu stavku u izborniku, a sve na jednoj stranici bilo je predugo za čitanje. Pregled je podijeljen na Danas, Korištenje, Ekipe, Dojmovi i Tehnika.

**Hrvati i regija u mjeri, većina sadržaja strana.**
Admin je primijetio da su ture previše išle preko hrvatskih igrača. Hrvati i regija ostaju (otprilike četvrtina do trećina), ostalo su strani igrači, klubovi i događaji.

**Sadržaj iz svih razdoblja, a novije dublje ispod površine.**
Admin je pregledao prvi uzorak (sve odobreno) i tražio da se ne izbjegavaju 2010-e i 2020-e. Za novije razdoblje pitaju se manje poznati igrači i detalji, jer je svježe pa ga znalci prate.

**Viša letvica za sadržaj igara i donja granica 900 u igrama.**
Velik dio sadržaja igara bio je prelagan za iskusne kvizaše (npr. 72 od 78 Redoslijeda označeno lako). Nova letvica: lako = ~70 % ekipe zna, teško = 15–30 %. Općepoznato je zabranjeno, a fokus je na 90-ima i 2000-ima, kultnim igračima, nižim ligama i Balkanu. Igre ne biraju sadržaj ispod 900, ali ga ne brišu: dok novog nema dovoljno, dopune se najtežima od lakših.

**Novi sadržaj iz Claude chata admin prvo vidi u tablici.**
Admin želi odlučiti prije nego išta uđe u aplikaciju. U tablici bira Dodaj / Izmijeni / Odbaci i ostavlja komentar, a Claude upiše samo odobreno.

**Bingo provjera samo nakon AI generiranja; igrače iz chata provjerava Claude.**
Admin ne želi da mu provjera stoji u adminu. Sadržaj iz chata ionako zajedno pregledaju, pa Claude za to koristi skrivenu adresu `/admin/ai-igre?provjeri=1`.
*Zamjenjuje (isti dan): provjera se pokretala sama pri svakom otvaranju „AI za igre”.*

**AI procjena težine novog sadržaja radi se sama, čim je admin u panelu.**
Admin ne želi ručno klikati za nešto što uvijek treba napraviti. Procjena je jeftina i dio je dodavanja sadržaja, pa ne treba ni gumb ni prekidač. Ne radi u rasporedu (bez admina), nego dok je admin u panelu.
*Zamjenjuje (isti dan): gumb „Procijeni (AI)” i prekidač „Dnevna AI procjena”.*

**Ništa od AI-ja ne ide pred ekipu bez admina.**
Admin želi sam pregledati sve što AI napravi ili nađe. Generator pitanja sprema samo nacrte. AI izmjene aktivnih pitanja (Reci AI-ju, obrada prijava, AI urednik) su prijedlozi s Odobri / Odbij. Sadržaj igara i AI teme za 60 sekundi su skice. Bingo provjera samo upiše podatke, a objavu radi admin.
*Zamjenjuje: generator je prije pitanja koja prođu provjeru stavljao ravno u trening, a urednik je sam mijenjao i micao aktivna pitanja.*

**Automatika koja troši AI samo uz prekidač, a novi prekidači su zadano isključeni.**
Admin ne želi trošak koji nije sam pokrenuo. Tjedni generator ima prekidač. Bingo provjera i procjena težine izbačene su iz dnevnog rasporeda.

**AI generiranje sadržaja igara i pregled na jednom mjestu: „AI za igre” pod AI.**
Pregled svega novog na jednom mjestu je brži od obilaženja svake igre. Gumb „Provjeri igrače” je maknut: Bingo igrači dodani kroz AI se provjere sami. Za one iz Claude chata admin i Claude ionako zajedno provjere, a aplikacija ih provjeri i kad se otvori „AI za igre”.

**Varijante koje prihvati AI sudac i dalje ulaze same.**
To su sitnice (npr. samo prezime) kojih ima puno, pa bi pregled bio naporan. Igrač ionako odmah dobije bod. Ako je neka kriva, admin je makne u pitanju (Uredi).

**Podaci o igračima (Bingo, Lanac) s Wikipedije i Wikidate, ne iz AI-ja.**
AI je pri dopuni podataka o igračima griješio u otprilike 40 % slučajeva (krivi klubovi, trofeji). Činjenica pročitana s Wikipedije i potvrđena na Wikidati je provjerljiva. Igrač ulazi u igru tek kad se izvori slože, a inače ga admin pregleda.

**Zaštita od imenjaka preko očekivane reprezentacije.**
Pretraga po imenu znala je naći krivog igrača (Luis Suárez → Kolumbijac, Emerson → Talijan, Anderson → Englez). Ako članak kaže drugu reprezentaciju, igrač ide na pregled umjesto u igru. Za imenjake se upisuje točan naslov članka.

**Trofeji samo kao igrač i samo osvojeni.**
Inače bi pomoćni trener dobio Svjetsko prvenstvo (Walter Samuel, 2022), a finalist naslov.

**Kategorija „Igrao u MLS-u” → „Igrao u SAD-u / Kanadi”.**
Podaci uključuju i stare američke lige (NASL, USL), pa bi „MLS” bio netočan (npr. Cruyff).

**Lanac bez vlastite baze igrača.**
Baza svih igrača bi brzo postala prevelika i teška za održavanje. Suigrači se provjeravaju po godinama u istom klubu ili reprezentaciji (Wikipedija). AI odlučuje samo kad izvor ne zna, a presude se pamte.

**Težina se određuje igranjem, a ne pitanjem pri ulasku.**
Admin ne voli pitati ljude koliko znaju. Samoprocjena je ionako nepouzdana. Razina igrača i težina sadržaja se pomiču s odgovorima (Elo/Rasch). AI daje samo početnu procjenu.

**Publika su iskusni kvizaši.**
Igre su bile prelagane. „Lako” znači lako za znalca. Novi sadržaj se piše otprilike 20 % lako, 40 % srednje, 40 % teško.

**Sadržaj igara dodaje Claudeov chat izravno u bazu.**
Admin sadržaj puni preko svog Claude chata koji ima pristup bazi, bez kopiranja. Upute za to su u `sadrzaj-igara.md` (i u Claude projektu). Admin panel ima i „AI ovdje” za brzo punjenje.

**Liste u adminu imaju stranice, a ne „Prikaži više”.**
Kao Baza pitanja: preglednije kad sadržaja ima puno.

**Dokumentacija u `docs/` se održava uz svaku promjenu.**
Da se odluke i pravila ne gube po porukama uz izmjene.

## 8. 12. 2026.

**Limiti samo na igrama koje troše AI.**
Trošak raste samo s AI-jem: 60 sekundi 10 dnevno, vlastite teme 5 dnevno, Lanac 10 dnevno. Ostale igre su neograničene.

**Bez križić-kružića i Wordla.**
Dogovor s adminom: te igre se ne dodaju.

**Dnevni kviz: ista pitanja istim redom za sve.**
Na kratko su pitanja i ABC odgovori bili izmiješani po igraču. Vraćeno je zbog fer usporedbe u ligi.

**Liga mjeseca: bodovi kao u F1, 20 najboljih dana, zadnja 3 dana dvostruko.**
Nagrađuje redovitost, ali jedan propušten dan ne uništi mjesec. Finiš drži napetost do kraja.

**XP odvojen od lige.**
XP nagrađuje sav trud u aplikaciji. Liga ostaje samo dnevni kviz, gdje su uvjeti isti za sve.

**Rejting dvoboja (Elo), najviše 2 dvoboja dnevno protiv istog protivnika.**
Pobjeda nad jačim vrijedi više. Ograničenje sprječava namještanje.

**60 sekundi: netočan pojam −1.**
Inače se isplati nasumično nabrajati. Ponovljeno i neprovjereno se ne kažnjava, a ukupno ne ide ispod 0.

**Obavijesti isključene dok ih korisnik sam ne uključi; najviše 2 dnevno, ništa od 22 do 8 h.**
Obavijesti ne smiju smetati, jer inače ih ljudi isključe zauvijek.

**Izazovi istječu nakon 7 dana.**
Da popisi ne rastu bez kraja.

**Lozinke iz poznatih curenja se odbijaju (HaveIBeenPwned).**
Zamjena za plaćenu Supabase Pro opciju. Lozinka se ne šalje nikamo (k-anonimnost).

**Uvedene ekipe, ljestvice i rejting.**
*Zamjenjuje odluku od 4. 12. „nema rang lista”.* Natjecanje i društveni dio motiviraju na redovito igranje. Učenje (trening, napredak po temama) ostaje.

## 6. 12. 2026.

**Naučeno nakon 2 točna zaredom, a naučeno se više ne vraća.**
Jasniji napredak. Broj naučenih samo raste.

**Prijave loših pitanja čekaju admina, ne idu automatski AI-ju.**
Admin želi kontrolu nad izmjenama pitanja.

**AI pamćenje: najviše 70 pravila.** *(Zamijenjeno 9. 12. 2026.: sada 100.)*
Više pravila razvodnjava upute i poskupljuje svaki AI poziv.

## 5. 12. 2026.

**Trening bez samoocjenjivanja.**
Aplikacija sama ocijeni odgovor: brže je i iskrenije od „Znao / Nisam”.

**Profil pitanja iz ocjena stvarnih setova.**
AI piše i bira pitanja po ukusu ekipe (razdoblje oko 1994.–2015., balkanske veze, igrači barem srednje poznati).

**Generator: provjera činjenica i AI urednik prije nego pitanje uđe u trening.**
Krivo pitanje u treningu uči krivu stvar. Sumnjiva pitanja ne idu igračima.

**Karijera i postava iz Wikipedia infoboxa, a ne AI teksta.**
Brojke (nastupi, golovi, godine) moraju biti točne.

**Slikovna pitanja: grbovi srednje poznatih klubova i stadioni, ime zacrnjeno, bez velikana.**
Grbovi velikih klubova su prelagani.

**Teme: BiH spojena u Domaći nogomet, Reprezentacije samo Hrvatska, Navijačka scena izbačena.**
Prema onome što ekipa stvarno dobiva na kvizovima.

## 4. 12. 2026.

**Stack: Next.js + Supabase + Vercel + Anthropic.**
Besplatno za ovoliku ekipu, a AI košta par eura mjesečno. PWA umjesto aplikacije u trgovini.

**Prijava korisničkim imenom; članove dodaje admin, bez samoregistracije.**
Zatvorena aplikacija za ekipu. *Poslije proširena: ekipe se mogu otvoriti i članovi pozivaju linkom (8. 12.).*

**Služi učenju, nema rang lista.**
*Zamijenjeno 8. 12.*
