"""Generira supabase/seed.sql iz probnih setova koje je ekipa ocijenila.
Izbačena su pitanja ocijenjena "Nije naš stil" (3). Pokreni: python3 scripts/seed_questions.py
"""
import json
from pathlib import Path

# (prompt, answer, format, topics, trick, difficulty, source, extra)
# extra: accepted, explanation, options, correct, items, revealed, full
Q = []


def q(prompt, answer, fmt, topics, trick, diff, source, **extra):
    Q.append(dict(prompt=prompt, answer=answer, format=fmt, topics=topics, trick=trick, difficulty=diff, source=source, **extra))


ABC = "ABC"
# ───────────── Set 1 ("Pitanja") ─────────────
q("Koji je napadač Dinama bio najbolji strijelac HNL-a 2025./26.?", "Dion Drena Beljo", "Otvoreno", ["Domaći nogomet"], "Aktualno", 2, "hr.wikipedia.org", explanation="31 gol.", accepted=["Beljo"])
q("Tko su prva tri strijelca HNL-a 2026./27. (stanje krajem listopada)?", "Beljo, Frederiksen, Nestorovski", "Nabrajanje", ["Domaći nogomet"], "Aktualno – zastarijeva", 3, "hnl.com.hr",
  items=[("Dion Beljo", ["Beljo"]), ("Emil Frederiksen", []), ("Ilija Nestorovski", [])], explanation="Beljo (Dinamo) 12, Frederiksen (Istra 1961) 8, Nestorovski (Slaven Belupo) 7.")
q("Tragovi:\n1) U sezoni 2025./26. bio je drugi strijelac HNL-a sa 17 golova.\n2) Klub mu je na kraju te sezone ispao iz lige.\n3) Igra u gradu heroju na Dunavu.", "Jakov Puljić", "Tragovi", ["Domaći nogomet"], "Aktualno", 4, "hr.wikipedia.org", explanation="Vukovar 1991.")
q("Tko je najbolji strijelac u povijesti HNL-a?", "Davor Vugrinec", ABC, ["Domaći nogomet", "Povijest"], "Rekordi", 3, "hr.wikipedia.org",
  options=["A) Marko Livaja", "B) Davor Vugrinec", "C) Ardian Kozniku", "D) Ivica Olić"], correct=1, explanation="145 golova (zaključno s 2024./25.).")
q("Tko je bio najbolji strijelac prve sezone samostalne HNL (1992.)?", "Ardian Kozniku", "Otvoreno", ["Domaći nogomet", "Povijest"], "Prvi u povijesti", 4, "rsssf.org", explanation="Hajduk, 12 golova.")
q("Od kojeg je islandskog kluba Zrinjski ispao u 2. pretkolu Konferencijske lige 2026./27.?", "Valur", "Otvoreno", ["Domaći nogomet (BiH)", "Europska natjecanja"], "Ostale lige / iznenađenje", 4, "uefa.com", explanation="Valur iz Reykjavíka.")
q("Koji BiH klub igra ligašku fazu Konferencijske lige 2026./27.?", "Borac Banja Luka", "Otvoreno", ["Domaći nogomet (BiH)", "Europska natjecanja"], "Aktualno", 3, "sky.de", accepted=["Borac"])
q("Koji je norveški klub izbacio Dinamo u play-offu Lige prvaka 2026. (ukupno 5:3)?", "Viking", "Otvoreno", ["Europska natjecanja", "Domaći nogomet"], "Aktualno", 3, "espn.com", explanation="Viking iz Stavangera.", accepted=["Viking Stavanger"])
q("Dinamo je u kvalifikacijama LP 2026. nakon produžetaka izbacio švicarskog prvaka koji je naslov osvojio kao veliko iznenađenje. Koji je to klub?", "Thun", "Otvoreno", ["Europska natjecanja", "Ostale lige"], "Ostale lige / iznenađenje", 4, "blick.ch", explanation="3:2 nakon produžetaka u Zagrebu, 1:1 u prvoj utakmici.", accepted=["FC Thun"])
q("Nabroji svih 8 protivnika Dinama u ligaškoj fazi Europske lige 2026./27.", "Hapoel Beer Sheva, Anderlecht, NEC, Sunderland, Leverkusen, Rennes, AZ, Sturm Graz", "Nabrajanje", ["Europska natjecanja"], "Aktualno", 4, "uefa.com",
  items=[("Hapoel Beer Sheva", ["Hapoel"]), ("Anderlecht", []), ("NEC", ["NEC Nijmegen"]), ("Sunderland", []), ("Leverkusen", ["Bayer Leverkusen"]), ("Rennes", []), ("AZ Alkmaar", ["AZ"]), ("Sturm Graz", ["Sturm"])])
q("Dinamo je u EL 2026. igrao s Hapoelom iz Beer Sheve. U kojem su se natjecanju prvi put sreli 2018. i kako su završile utakmice?", "Kvalifikacije Lige prvaka 2018.: 5:0 i 2:2", "Otvoreno", ["Europska natjecanja", "Povijest"], "Povezivanje – prijašnji susret", 4, "gnkdinamo.hr", explanation="5:0 za Dinamo u Zagrebu, 2:2 u uzvratu.")
q("Od kojeg je ciparskog kluba Hajduk ispao u kvalifikacijama EL 2026. nakon 2:0 na Poljudu i 0:4 nakon produžetaka u gostima?", "Pafos", "Otvoreno", ["Europska natjecanja"], "Aktualno", 2, "index.hr, tportal.hr")
q("Koga je Hajduk izbacio u play-offu Konferencijske lige 2026. i tako tek treći put u povijesti ušao u glavnu fazu nekog europskog natjecanja?", "Raków Częstochowa", "Otvoreno", ["Europska natjecanja"], "Aktualno + rekord", 3, "glashrvatske.hrt.hr", explanation="2:2 u Splitu, 3:2 nakon produžetaka u Poljskoj.", accepted=["Rakow"])
q("Finale Lige prvaka 2026. u Budimpešti: PSG – Arsenal 1:1, penali 4:3. Koji je igrač Arsenala promašio odlučujući penal?", "Gabriel", ABC, ["Europska natjecanja"], "Aktualno", 3, "uefa.com",
  options=["A) Saka", "B) Gabriel", "C) Eze", "D) Rice"], correct=1, explanation="Gabriel Magalhães.")
q("Koji je igrač zabio u finalima Lige prvaka za dva različita engleska kluba, 2021. i 2026.?", "Kai Havertz", "Otvoreno", ["Europska natjecanja"], "Povezivanje", 3, "uefa.com", explanation="Chelsea 2021., Arsenal 2026.")
q("Koji je trener 2026. s Aston Villom osvojio Europa ligu, svoju petu u karijeri?", "Unai Emery", "Otvoreno", ["Europska natjecanja"], "Rekordi", 2, "uefa.com", explanation="Finale u Istanbulu: Freiburg – Aston Villa 0:3.")
q("Koji je hrvatski reprezentativac u svibnju 2026. igrao finale Europa lige za Freiburg, a na SP-u je njegov jedva vidljiv dodir lopte kosom doveo do poništenja izjednačenja Hrvatske protiv Portugala?", "Igor Matanović", "Tragovi", ["Europska natjecanja", "SP/EP", "Reprezentacije"], "Hrvatska veza + povezivanje", 4, "uefa.com, goal.com")
q("Nabroji sve osvajače Konferencijske lige (2022.–2026.)", "Roma, West Ham, Olympiacos, Chelsea, Crystal Palace", "Damoklov mač", ["Europska natjecanja"], "Popis", 3, "uefa.com",
  items=[("Roma", ["AS Roma"]), ("West Ham", []), ("Olympiacos", ["Olympiakos", "Olimpijakos"]), ("Chelsea", []), ("Crystal Palace", ["Palace"])],
  explanation="2022. Roma, 2023. West Ham, 2024. Olympiacos, 2025. Chelsea, 2026. Crystal Palace (1:0 protiv Rayo Vallecana, gol Mateta).")
q("Koja su dva igrača Crystal Palacea 2026. postala osvajači i Europa lige i Konferencijske lige?", "Daichi Kamada i Yeremy Pino", "Otvoreno", ["Europska natjecanja"], "Zanimljivost", 5, "uefa.com", explanation="Kamada je EL osvojio s Frankfurtom, Pino s Villarrealom.")
q("Koja su dva hrvatska igrača zabila gol u finalu Lige prvaka?", "Mario Mandžukić i Ivan Rakitić", "Otvoreno", ["Europska natjecanja", "Reprezentacije"], "Hrvatska veza", 3, "AI znanje", explanation="Mandžukić 2013. za Bayern i 2017. za Juventus, Rakitić 2015. za Barcelonu.")
q("Od kojeg je kluba Hajduk ispao u četvrtfinalu Lige prvaka 1994./95.?", "Ajax", "Otvoreno", ["Europska natjecanja", "Povijest"], "Hrvatski klubovi u Europi", 3, "AI znanje")
q("Tko je zabio 4 gola Dinamu u porazu 9:2 u Münchenu (LP, rujan 2024.)?", "Harry Kane", "Otvoreno", ["Europska natjecanja"], "Hrvatski klubovi u Europi", 2, "AI znanje")
q("Najveća pobjeda Hrvatske u povijesti je 10:0 protiv San Marina 2016. Koja su dva igrača u toj utakmici zabila hat-trick?", "Mario Mandžukić i Nikola Kalinić", "Otvoreno", ["Reprezentacije"], "Rekordi", 3, "hns.team", explanation="Rujevica, 4. 6. 2016.")
q("Tko je zabio jedini gol Hrvatske u porazu 1:2 od Portugala u šesnaestini finala SP 2026. (Toronto)?", "Ivan Perišić", "Otvoreno", ["SP/EP", "Reprezentacije"], "Aktualno", 2, "skysports.com")
q("Zašto je VAR poništio Gvardiolov gol za 2:2 protiv Portugala na SP 2026.?", "Zaleđe Pašalića", "Otvoreno", ["SP/EP", "Reprezentacije"], "Aktualno / kontroverza", 3, "goal.com, si.com", explanation="Senzor (čip) u lopti zabilježio je da ju je prije toga kosom dotaknuo Matanović, pa je Pašalić bio u zaleđu.", accepted=["zaleđe", "offside"])
q("Na koliko je Svjetskih prvenstava nastupio Luka Modrić?", "5", "Otvoreno", ["SP/EP", "Reprezentacije"], "Rekordi", 2, "obozrevatel.com", explanation="2006., 2014., 2018., 2022., 2026.", accepted=["pet"])
q("Koju je reprezentaciju BiH izbacila u finalu doigravanja za SP 2026.?", "Italiju", "Otvoreno", ["SP/EP", "Reprezentacije (BiH)"], "Aktualno", 2, "espn.com", explanation="1:1, pobjeda na penale.", accepted=["Italija"])
q("Koji je 18-godišnjak zabio prvi gol BiH u pobjedi 3:1 nad Katarom na SP 2026.?", "Kerim Alajbegović", "Otvoreno", ["SP/EP", "Reprezentacije (BiH)"], "Aktualno / mladi igrač", 3, "novilist.hr")
q("Tko je zabio prvi gol BiH u povijesti Svjetskih prvenstava (2014.)?", "Vedad Ibišević", "Otvoreno", ["SP/EP", "Reprezentacije (BiH)", "Povijest"], "Prvi u povijesti", 3, "AI znanje", explanation="Protiv Argentine na Maracani.")
q("Od koga je BiH ispala u šesnaestini finala SP 2026.?", "SAD", "Otvoreno", ["SP/EP", "Reprezentacije (BiH)"], "Aktualno", 3, "espn.com", explanation="0:2.", accepted=["Amerika", "USA", "Sjedinjene Države"])
q("Tko je zabio jedini gol u finalu SP 2026. (Španjolska – Argentina 1:0 nakon produžetaka)?", "Ferran Torres", "Otvoreno", ["SP/EP"], "Aktualno", 2, "fifa.com, npr.org")
q("Koja je reprezentacija osvojila treće mjesto na SP 2026. i s kojim rezultatom?", "Engleska, 6:4 protiv Francuske", "Otvoreno", ["SP/EP"], "Aktualno / neobičan rezultat", 3, "BBC na srpskom")
q("Koji je igrač prvi u povijesti dvaput osvojio Zlatnu kopačku SP-a?", "Kylian Mbappé", "Otvoreno", ["SP/EP"], "Rekordi", 2, "espn.com", explanation="2022. i 2026.; na SP 2026. zabio je 10 golova.")
q("Nabroji dobitnike četiri glavne nagrade SP 2026.: Zlatna lopta, Zlatna kopačka, Zlatna rukavica, najbolji mladi igrač", "Rodri, Mbappé, Unai Simón, Pau Cubarsí", "Nabrajanje", ["SP/EP"], "Popis", 3, "nbcsports.com",
  items=[("Rodri", []), ("Mbappé", []), ("Unai Simón", []), ("Pau Cubarsí", [])])
q("Koja je reprezentacija u osmini finala SP 2026. pobijedila Brazil 2:1?", "Norveška", "Otvoreno", ["SP/EP"], "Iznenađenje", 3, "fifa.com")
q("Nabroji svih 8 reprezentacija koje su osvojile Svjetsko prvenstvo", "Urugvaj, Italija, Njemačka, Brazil, Engleska, Argentina, Francuska, Španjolska", "Nabrajanje", ["SP/EP", "Povijest"], "Popis", 2, "AI znanje",
  items=[(x, []) for x in ["Urugvaj", "Italija", "Njemačka", "Brazil", "Engleska", "Argentina", "Francuska", "Španjolska"]])
q("Spoji maskote sa SP-ovima: Footix, Goleo VI, Zakumi, Fuleco, Zabivaka, La'eeb", "1998. Footix, 2006. Goleo VI, 2010. Zakumi, 2014. Fuleco, 2018. Zabivaka, 2022. La'eeb", "Nabrajanje", ["SP/EP"], "Maskote i lopte", 4, "AI znanje",
  items=[("Footix 1998", ["Footix Francuska"]), ("Goleo 2006", ["Goleo Njemačka"]), ("Zakumi 2010", ["Zakumi Južna Afrika"]), ("Fuleco 2014", ["Fuleco Brazil"]), ("Zabivaka 2018", ["Zabivaka Rusija"]), ("La'eeb 2022", ["La'eeb Katar", "Laeeb 2022"])])
q("Kako su se zvale službene lopte SP-a 2010., 2014., 2018. i 2022.?", "Jabulani, Brazuca, Telstar 18, Al Rihla", "Nabrajanje", ["SP/EP"], "Maskote i lopte", 3, "AI znanje",
  items=[("Jabulani", []), ("Brazuca", []), ("Telstar 18", ["Telstar"]), ("Al Rihla", ["Rihla"])])
q("Na Euru 2024. Zlatnu kopačku podijelilo je šest igrača s po 3 gola. Nabroji ih.", "Kane, Musiala, Mikautadze, Gakpo, Olmo, Schranz", "Damoklov mač", ["SP/EP"], "Popis s otkrivenom stavkom", 5, "AI znanje",
  items=[("Harry Kane", []), ("Jamal Musiala", []), ("Georges Mikautadze", []), ("Cody Gakpo", []), ("Dani Olmo", []), ("Ivan Schranz", [])], revealed="Ivan Schranz")
q("Tko je zabio pobjednički gol u finalu Eura 2024. (Španjolska – Engleska 2:1)?", "Mikel Oyarzabal", "Otvoreno", ["SP/EP"], "", 2, "AI znanje")
q("Koja su braća igrala jedan protiv drugoga na SP 2010. i 2014., svaki za drugu reprezentaciju?", "Jérôme i Kevin-Prince Boateng", "Otvoreno", ["SP/EP"], "Braća", 3, "AI znanje", explanation="Jérôme za Njemačku, Kevin-Prince za Ganu.", accepted=["Boateng", "braća Boateng"])
q("Koja su braća igrala jedan protiv drugoga na Euru 2016. (Švicarska – Albanija)?", "Granit i Taulant Xhaka", "Otvoreno", ["SP/EP"], "Braća", 3, "AI znanje", explanation="Granit za Švicarsku, Taulant za Albaniju.", accepted=["Xhaka", "braća Xhaka"])
q("Nabroji sve osvajače Lige nacija", "Portugal, Francuska, Španjolska, Portugal", "Nabrajanje", ["SP/EP"], "Popis", 3, "AI znanje",
  items=[("Portugal", []), ("Francuska", []), ("Španjolska", [])], explanation="2019. Portugal, 2021. Francuska, 2023. Španjolska, 2025. Portugal.")
q("Tko je zabio prvi zlatni gol u povijesti Svjetskih prvenstava?", "Laurent Blanc", "Otvoreno", ["SP/EP", "Povijest"], "Prvi u povijesti", 4, "AI znanje", explanation="Francuska – Paragvaj, SP 1998.")
q("U kojem je gradu Antonín Panenka izveo svoj slavni penal u finalu Eura 1976.?", "Beograd", ABC, ["SP/EP", "Povijest"], "", 3, "AI znanje", options=["A) Prag", "B) Beograd", "C) Beč", "D) Zagreb"], correct=1)
q("Nabroji sve trenere Manchester Uniteda nakon Fergusona (stalne i privremene), stanje prosinac 2026.", "Moyes, Giggs, van Gaal, Mourinho, Solskjær, Carrick, Rangnick, ten Hag, van Nistelrooy, Amorim, Fletcher", "Nabrajanje", ["Europske lige"], "Popis – ažurirano", 4, "aljazeera.com, rte.ie",
  items=[(x, a) for x, a in [("Moyes", []), ("Giggs", []), ("van Gaal", ["Van Gal"]), ("Mourinho", []), ("Solskjær", ["Solskjaer", "Ole"]), ("Carrick", []), ("Rangnick", []), ("ten Hag", []), ("van Nistelrooy", ["Nistelrooy"]), ("Amorim", []), ("Fletcher", [])]],
  explanation="Privremeni: Giggs, Carrick (2021.), Rangnick, van Nistelrooy, Fletcher. Carrick je od siječnja 2026. privremeni, a od svibnja stalni.")
q("Tragovi:\n1) Prvi klub bila mu je Marsonia.\n2) S ruskim klubom osvojio je Kup UEFA 2005.\n3) Zabio je hat-trick Lyonu u polufinalu Lige prvaka 2010.\n4) Zabio je Engleskoj na Wembleyju 2007.", "Ivica Olić", "Tragovi", ["Reprezentacije", "Europske lige"], "Karijera", 3, "AI znanje")
q("Transfer-put: Marsonia → NK Zagreb → Dinamo → Wolfsburg → Bayern → Atlético Madrid → Juventus → Al-Duhail → Milan. O kome je riječ?", "Mario Mandžukić", "Transfer put", ["Reprezentacije", "Europske lige"], "Karijera", 2, "AI znanje")
q("Transfer-put: PSG → Alemannia Aachen → Hoffenheim → Stuttgart → Hertha → Schalke. O kome je riječ?", "Vedad Ibišević", "Transfer put", ["Reprezentacije (BiH)", "Europske lige"], "Karijera", 4, "AI znanje")
q("Asocijacija:\nA: Golf, Polo, Passat, Tiguan\nB: Grafite, Misimović, Džeko, Magath\nC: čopor, zavijanje, pun Mjesec, Crvenkapica\nD: dvorac, utvrda, zidine, njemački „grad”", "Wolfsburg", "Asocijacija", ["Europske lige"], "Hrvatska veza (Olić, Perišić, Mandžukić igrali ondje)", 3, "AI znanje",
  explanation="A: Volkswagen, B: prvak Bundeslige 2009., C: Vuk, D: Burg.")
q("Koji je broj dresa Manchester City umirovio u čast Marc-Viviena Foéa?", "23", "Otvoreno", ["Europske lige", "Povijest"], "Preminuli igrači / brojevi dresova", 4, "AI znanje")
q("Koji je broj Sevilla umirovila nakon smrti Antonija Puerte 2007.?", "16", "Otvoreno", ["Europske lige", "Povijest"], "Preminuli igrači / brojevi dresova", 4, "AI znanje")
q("Koji je moldavski klub 2021. pobijedio Real Madrid 2:1 na Santiago Bernabéuu u Ligi prvaka?", "Sheriff Tiraspol", "Otvoreno", ["Europska natjecanja", "Ostale lige"], "Iznenađenje", 3, "AI znanje", explanation="Pobjednički gol zabio je Sébastien Thill.", accepted=["Sheriff", "Šerif"])
q("U kojem je filmu Elijah Wood glumio američkog studenta koji upada u huligansku skupinu navijača West Hama?", "Green Street", "Otvoreno", ["Navijačka scena"], "Filmovi", 2, "AI znanje", explanation="Green Street (Hooligans), 2005.", accepted=["Green Street Hooligans", "Hooligans"])
q("Koja je utakmica 13. svibnja 1990. prekinuta neredima na Maksimiru, a pamti se po Bobanovu udarcu policajcu?", "Dinamo – Crvena zvezda", "Otvoreno", ["Navijačka scena", "Povijest"], "Poznati događaji", 1, "AI znanje", accepted=["Dinamo Zvezda", "Dinamo - Crvena Zvezda"])
q("Koje je godine osnovana Torcida, najstarija organizirana navijačka skupina u Europi?", "1950.", ABC, ["Navijačka scena", "Povijest"], "", 2, "AI znanje", options=["A) 1946.", "B) 1950.", "C) 1961.", "D) 1986."], correct=1, explanation="28. listopada 1950.")
q("Stadion kojem je jedna strana uklesana u stijenu kamenoloma, a iza golova nema tribina. Koji je to stadion?", "Estádio Municipal de Braga", "Otvoreno", ["Europske lige"], "Specifični stadioni", 3, "Wikimedia Commons", accepted=["Braga", "stadion Brage", "Municipal de Braga"])
q("Na stadionu Pecara igra koji klub?", "NK Široki Brijeg", "Otvoreno", ["Domaći nogomet (BiH)"], "Stadioni blizu nas", 2, "Wikimedia Commons", accepted=["Široki Brijeg", "Široki"])
q("Tko je sudio utakmicu Argentina – Engleska 1986. u kojoj je Maradona zabio „Božjom rukom”?", "Ali Bin Nasser", "Otvoreno", ["SP/EP", "Povijest"], "", 5, "AI znanje", explanation="Sudac iz Tunisa.", accepted=["Bin Nasser", "Ali Bennaceur", "Bennaceur"])

# ───────────── Set 2 ─────────────
q("BiH je u Zenici izbacila Italiju 4:1 na penale. Koji je jedini Talijan zabio svoj penal u raspucavanju?", "Sandro Tonali", "Otvoreno", ["Reprezentacije (BiH)", "SP/EP"], "Aktualni povod → sloj dublje", 3, "nbcsports.com, b92.net", explanation="Promašili su Pio Esposito i Bryan Cristante.")
q("Koji je talijanski stoper u Zenici dobio izravni crveni karton jer je srušio Memića?", "Alessandro Bastoni", ABC, ["Reprezentacije (BiH)", "SP/EP"], "Aktualni povod → sloj dublje", 3, "b92.net, espn.com",
  options=["A) Bastoni", "B) Barella", "C) Cristante", "D) Di Lorenzo"], correct=0)
q("Tko je zabio za BiH za 1:1 protiv Italije u Zenici (79. minuta)?", "Haris Tabaković", "Otvoreno", ["Reprezentacije (BiH)", "SP/EP"], "Aktualni povod → sloj dublje", 3, "uefa.com, espn.com", explanation="Italija je vodila golom Moisea Keana nakon Vasiljeve pogreške.")
q("Norveška je na SP 2026. izbacila Brazil s 2:1. Na kojem su se SP-u prije toga sreli i kako je završilo?", "SP 1998., opet 2:1 za Norvešku", "Otvoreno", ["SP/EP", "Povijest"], "Povezivanje – prijašnji susret", 4, "heraldcorp.com", explanation="Susret u skupini. Norveška nikad nije izgubila od Brazila na SP-u.")
q("Protiv Norveške Brazil je imao penal, ali ga Vinícius nije pucao. Koji ga je veznjak promašio?", "Bruno Guimarães", "Otvoreno", ["SP/EP"], "Aktualni povod → sloj dublje", 3, "nbcnewyork.com, beinsports.com", explanation="Obranio je Ørjan Nyland.")
q("Tko je nakon SP 2026. najbolji strijelac u povijesti Svjetskih prvenstava?", "Kylian Mbappé", "Otvoreno", ["SP/EP"], "Rekordi", 3, "foxsports.com", explanation="Prestigao je Messija golovima u utakmici za 3. mjesto.")
q("Koji je ruski vratar branio za PSG u finalu LP 2026., kad mu je Havertz zabio već u 6. minuti?", "Matvei Safonov", "Otvoreno", ["Europska natjecanja"], "Aktualni povod → sloj dublje", 4, "uefa.com", accepted=["Safonov"])
q("S koja dva igrača s prostora bivše Jugoslavije je Ivica Olić 2005. s CSKA osvojio Kup UEFA?", "Elvir Rahimić i Miloš Krasić", "Otvoreno", ["Europska natjecanja", "Povijest"], "Balkanska veza", 4, "vreme.com, cska.in", explanation="Rahimić (BiH) i Krasić (Srbija i Crna Gora).")
q("KARIJERA – pogodi igrača:\n2005–2009 Hajduk 59 (32)\n2006 → Pula Staro Češko (pos.) 12 (3)\n2007 → Šibenik (pos.) 8 (3)\n2009–2011 Blackburn Rovers 44 (7)\n2011–2015 Dnipro 86 (37)\n2015–2018 Fiorentina 68 (27)\n2017–2018 → Milan (pos.) 31 (6)\n2018–2020 Atlético Madrid 17 (2)\n2019–2020 → Roma (pos.) 15 (5)\n2020–2022 Hellas Verona 33 (6)\n2022–2025 Hajduk 40 (10)\nReprezentacija: Hrvatska 2008–2018, 42 (15)", "Nikola Kalinić", "Karijera", ["Reprezentacije", "Europske lige"], "Karijera", 3, "en.wikipedia.org")
q("Nabroji dobitnike SuperSport HNL nagrada 2025./26.: najbolji trener, najbolji strijelac, najbolji vratar, najbolji mladi igrač.", "Kovačević, Beljo, Malenica, Stojković", "Nabrajanje", ["Domaći nogomet"], "Aktualno", 3, "croatiaweek.com, hns.family",
  items=[("Mario Kovačević", []), ("Dion Drena Beljo", ["Beljo"]), ("Marko Malenica", []), ("Luka Stojković", [])], explanation="Kovačević (Dinamo), Beljo (Dinamo), Malenica (Osijek), Stojković (Dinamo). U izboru Trofej Nogometaš najbolji mladi je Jagušić.")
q("Nabroji svih 8 hrvatskih strijelaca na SP 2018.", "Modrić, Rebić, Rakitić, Badelj, Perišić, Mandžukić, Kramarić, Vida", "Damoklov mač", ["SP/EP", "Reprezentacije"], "Popis s otkrivenom stavkom", 3, "AI znanje",
  items=[(x, []) for x in ["Modrić", "Rebić", "Rakitić", "Badelj", "Perišić", "Mandžukić", "Kramarić", "Vida"]], revealed="Badelj")
q("Unai Emery je 2026. osvojio petu Europa ligu. S kojim je klubovima osvojio tih pet naslova?", "Sevilla, Villarreal, Aston Villa", "Nabrajanje", ["Europska natjecanja"], "Aktualni povod → sloj dublje", 3, "uefa.com",
  items=[("Sevilla", []), ("Villarreal", []), ("Aston Villa", ["Villa"])], explanation="Sevilla 2014., 2015., 2016.; Villarreal 2021.; Aston Villa 2026.")
q("Luis Enrique je 2026. postao trener s tri naslova Lige prvaka. S kojim klubovima i kojih godina?", "Barcelona 2015., PSG 2025. i 2026.", "Otvoreno", ["Europska natjecanja"], "Aktualni povod → sloj dublje", 3, "AP, thescore.com")
q("Asocijacija:\nA: Grbavica, plavi, Željo, Sarajevo\nB: Teplice, Ústí nad Labem, posudba, Prag\nC: Magath, Grafite, Misimović, 2009.\nD: QPR, 93:20, Agüero, Mancini", "Edin Džeko", "Asocijacija", ["Europske lige", "Reprezentacije (BiH)"], "Završava igračem", 3, "AI znanje",
  explanation="A: Željezničar, B: Češka, C: Wolfsburg, D: Manchester City.")
q("Asocijacija:\nA: Rheinfelden, Švicarska U-21, dvojno državljanstvo, St. Jakob-Park\nB: Gelsenkirchen, rudari, Veltins-Arena, plavo-bijeli\nC: Sánchez-Pizjuán, Emery, EL 2014., kapetan\nD: Berlin 2015., Juventus, MSN, Camp Nou", "Ivan Rakitić", "Asocijacija", ["Europske lige", "Reprezentacije"], "Završava igračem", 3, "AI znanje",
  explanation="A: Basel, B: Schalke, C: Sevilla, D: Barcelona.")
q("Tragovi:\n1) Mađarski reprezentativac.\n2) Prije Lisabona igrao je za Porto.\n3) U siječnju 2004. srušio se na terenu u utakmici protiv Vitórije Guimarães.\n4) Benfica je umirovila njegov broj 29.", "Miklós Fehér", "Tragovi", ["Europske lige", "Povijest"], "Preminuli igrači", 4, "AI znanje")
q("Koji je ciparski klub 2025. izbacio Crvenu zvezdu i prvi put ušao u Ligu prvaka, a 2026. izbacio i Hajduk iz kvalifikacija EL?", "Pafos", "Otvoreno", ["Europska natjecanja", "Ostale lige"], "Povezivanje", 3, "uefa.com, thescore.com, tportal.hr")
q("Koji je bjeloruski klub 2012. u Ligi prvaka pobijedio Bayern 3:1?", "BATE Borisov", "Otvoreno", ["Europska natjecanja", "Ostale lige"], "Pad diva / zanimljivost", 3, "AI znanje", accepted=["BATE"])
q("Prije 10:0 protiv San Marina, najveća pobjeda Hrvatske bila je 7:0. Protiv koje dvije reprezentacije?", "Andora i Australija", "Otvoreno", ["Reprezentacije", "Povijest"], "Činjenica iza činjenice", 4, "tportal.hr")


def sql_str(v):
    if v is None:
        return "null"
    return "'" + str(v).replace("'", "''") + "'"


def sql_arr(xs):
    return "array[" + ",".join(sql_str(x) for x in xs) + "]::text[]" if xs else "'{}'::text[]"


rows = []
for x in Q:
    items = x.get("items")
    list_items = json.dumps([{"answer": a, "accepted": acc} for a, acc in items], ensure_ascii=False) if items else None
    options = json.dumps(x.get("options"), ensure_ascii=False) if x.get("options") else None
    verified = x["source"] not in ("AI znanje",)
    src = None if x["source"] in ("AI znanje",) else x["source"]
    rows.append(
        "(" + ", ".join([
            sql_str(x["prompt"]), sql_str(x["answer"]), sql_arr(x.get("accepted", [])), sql_str(x.get("explanation")),
            sql_str(x["format"]), f"{sql_str(options)}::jsonb" if options else "null", str(x["correct"]) if "correct" in x else "null",
            f"{sql_str(list_items)}::jsonb" if list_items else "null", sql_str(x.get("revealed")), sql_arr(x["topics"]),
            sql_str(x["trick"] or None), str(x["difficulty"]), sql_str(src), "true" if verified else "false",
            "'active'", "'seed'", "now() - interval '60 days'",
        ]) + ")"
    )

out = """-- Probni set pitanja koje je ekipa ocijenila (bez "Nije naš stil").
-- Pokreni nakon migracije. Sigurno je pokrenuti samo jednom.
insert into public.questions (prompt, answer, accepted, explanation, format, options, correct_option, list_items, revealed_item, topics, trick, difficulty, source_label, verified, status, origin, published_at) values
""" + ",\n".join(rows) + ";\n"
Path(__file__).resolve().parent.parent.joinpath("supabase", "seed.sql").write_text(out, encoding="utf-8")
print(f"{len(Q)} pitanja → supabase/seed.sql")
