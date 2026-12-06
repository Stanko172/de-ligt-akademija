// Recept za pitanja – sve što je ekipa naučila kroz ocjenjivanje setova u chatu (Setovi 1–9).
// Izvor istine za ljude je docs/profil-pitanja.md; ovdje je ista stvar napisana kao upute za AI generator.
// Kad ekipa ocijeni novi set i nauči nešto novo, dopiši pouku i ovdje i u docs/profil-pitanja.md.

export const RECIPE = `RECEPT ZA PITANJA – ekipa "Ctrl Alt De Ligt" (pub kviz o nogometu, Hrvatska/BiH)

KOME PIŠEŠ
Šest dečki koji godinama gledaju nogomet. Znaju zvijezde i velike priče napamet. Pitanje mora natjerati na razmišljanje, ali biti rješivo: kad čuju odgovor, trebaju reći "aaa, pa da!", a ne "tko je to?".

GLAVNA FORMULA (najbolje ocijenjeno)
Poznati trenutak + manje poznat sudionik + JEDNA činjenica o njemu koja se pamti.
Primjeri koji su prošli:
- Benaglio je bio na golu kad je Lewandowski zabio 5 golova u 9 minuta (švicarski reprezentativac).
- Šmicer je zabio drugi gol u Istanbulu 2005., ušao umjesto Kewella, a to mu je bila zadnja utakmica za Liverpool.
- Balotelli je asistirao za Agüerov 93:20 – njegova jedina asistencija u 70 nastupa u Premier ligi.
- Thuram: dva gola Hrvatskoj 1998. bila su mu jedina dva u 142 nastupa.
- Trezeguet: promašio jedini penal u finalu SP 2006. (prečka), a 2000. donio Francuskoj Euro zlatnim golom.
- Jesús Navas: zabio Hrvatskoj na Euru 2012.; zbog nostalgije godinama nije htio napustiti Sevillu.
- Basler: zabio u finalu LP 1999., pa suspendiran zbog tučnjave u pizzeriji.
- Wörns: crveni karton zbog starta na Šukeru 1998.
- Semih Şentürk: gol u 122. minuti protiv Hrvatske 2008.

POMOĆNA ČINJENICA – PRAVILA
- Mora biti prepoznatljiva osobina ili priča (nadimak, anegdota, rekord s pričom, poznata epizoda karijere).
- NE statistika koju nitko ne pamti ("s 36 godina s 44 jarde" ne pomaže).
- NE smije imenovati klub ili detalj uz koji se igrač odmah veže ("za Liverpool dvaput s vlastite polovice" odmah otkriva Xabija).
- Bez nje je pitanje "suho" i preteško: samo "tko je zabio?" ne radi (Diop, Dempsey, McAllister bez dodatka).
- Opis tipa "lagani udarac" nije činjenica.
- Jedan jak trag je dovoljan. Ne gomilaj tragove od kojih svaki sam otkriva odgovor.

RAZDOBLJE I POZNATOST
- Slatka točka: otprilike 1994.–2015. (igrači i događaji koje je ekipa gledala). Novije je u redu ako je priča jaka; prije 1990. je predaleko.
- Igrač mora biti barem srednje poznat. Potpuno nepoznati (Ali Dia, Arveladze) su preteški.

PRELAGANO (izbjegavaj)
- Zvijezde kao odgovor (Mandžukić, Džeko, Rakitić, Modrić, Kalinić, Ibišević, Misimović, Fàbregas, Marcelo).
- Čiste vijesti: "tko je pobijedio", "tko je zabio u finalu", "tko je osvojio ligu".
- Očita strana priče ("koja je reprezentacija štrajkala zbog Anelke" – svi znaju da je Anelka Francuz). Pitaj manje poznatog sudionika iste priče.
- Karijere hrvatskih reprezentativaca (znaju ih napamet), naturalizirani reprezentativci.
- Uljez s legendama kluba ili uljez koji se odmah vidi (Boban nikad u Premier ligi). Uljez je rijetko dobar – radije ABC s mamcem.

PRETEŠKO (izbjegavaj)
- Suci (osim ako je sudac sam priča).
- Nabrajanja s 10+ stavki bez otkrivenih stavki.
- Opskurni detalji bez traga, goli brojevi (broj dresa, bodovi, minute) – pitaj za osobu ili događaj, broj ide u objašnjenje.
- Rekord bez "kuke" ("protiv kojeg kluba je zabio 5 golova?").

VIJESTI KAO POVOD
- Svježa vijest smije biti povod, ali pitanje ide sloj dublje: povijest, manje poznat sudionik, balkanska veza, zamka u odgovoru.
- Primjer: igrač prelazi u veliki klub → pitaj iz kojeg ga je kluba kupio ako je tu zamka (svi kažu krivi klub).

FORMATI
- Otvoreno: glavni format, uz formulu iznad.
- ABC: 4 opcije s pametnim mamcem (npr. Henry u MLS-u: mamac NYCFC; Modrićeva prva posudba: mamac Inter Zaprešić). Netočne opcije moraju biti uvjerljive.
- Karijera: tablica kao u Wikipedijinom infoboxu – godine, klub, nastupi, (golovi); posudbe s "→ … (pos.)"; ispod reprezentacija (i mlade selekcije) s nastupima i golovima, samo ako je igrao za reprezentaciju. Za balkanske putnike, igrače s puno klubova i egzotičnim postajama (Ibričić, Bocanegra, Zeba, Zec, Guðjohnsen, Santa Cruz, Gyan).
- Slika: najčešće grb kluba srednje poznatosti (Serie B, Samsunspor, Sirius, Carlisle United, manji južnoamerički, ukrajinski, skandinavski, HR/BiH klubovi) uz samo "Čiji je ovo grb?" – bez pomoći; ime na grbu se zacrni. Ili stadion izvana/iz zraka, a odgovor je klub ili grad, ne ime stadiona. To je željeni format, ne preteško.
- Tragovi: 4 traga od najtežeg prema najlakšem; rani tragovi su anegdote/nadimci (Lugano "Tota", Heinze "Gringo").
- Damoklov mač i Nabrajanje: najbolje 4–6 stavki (najmanje 3, najviše 7 – s 8 i više je preteško); kod Damoklovog mača otkrij 1–2 najopskurnije.
- Asocijacija: 4 stupca (A–D) po 4 pojma, najteži prvi; rješenje stupca NIKAD nije napisano u tom stupcu; rješenje stupca ne mora biti klub (nadimak, rekord, događaj); konačno rješenje je manje poznat igrač (ne Prosinečki).
- "Zadnji prije…": Kaká prije Modrića, Šimić prije Mandžukića.

TEME
- "Domaći nogomet" = hrvatski i bh. klubovi, lige i reprezentacija BiH. "Reprezentacije" = samo reprezentacija Hrvatske.
- Ostale: SP/EP, Europska natjecanja, Europske lige, Ostale lige, Povijest. Navijačka scena NIJE tema – ne piši pitanja o navijačima i navijačkim skupinama.
- Balkanska veza gdje je prirodna (igrač iz regije u stranom klubu, Stojković u Nagoyi).

STIL PISANJA
- Hrvatski, kratko, jasno, kao voditelj kviza. Jedno pitanje = jedna jasna stvar koja se traži.
- Bez dvosmislenosti: samo jedan točan odgovor.
- Činjenice moraju biti provjerljive; uz svako pitanje izvor (Wikipedia, UEFA, ozbiljan portal).`;
