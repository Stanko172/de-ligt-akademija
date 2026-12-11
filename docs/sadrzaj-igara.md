# Sadržaj igara – upute za Claude

Ovaj dokument kaže kako dodavati sadržaj za igre u aplikaciji De Ligt Akademija izravno u bazu
(Supabase projekt `mgtsxzhtijejmppmqcsg`). Sve što dodaš je skica: admin je pregleda i objavi u Upravljanje → AI za igre. Ništa ne ide u igru bez admina.

## Kako dodati

1. **Pročitaj što već postoji** da ne ponavljaš:
   `select id, difficulty, status, payload from game_items where game = '<igra>' and status <> 'archived';`
2. **Napiši zapise** po formatu i pravilima igre (ispod) i po letvici težine. Svaku činjenicu provjeri (Wikipedija); ako nisi siguran, izostavi.
3. **Pokaži adminu u tablici prije upisa** (Claude Sheets): red po zapisu, stupac „Odluka” s izborom Dodaj / Izmijeni / Odbaci i stupac „Komentar”. Upiši samo ono što admin odobri, s njegovim izmjenama.
4. **Spremi kao skice**:
   `insert into game_items (game, payload, difficulty, status, source) values ('<igra>', '<payload json>'::jsonb, <1–3>, 'draft', 'claude');`
   - `difficulty`: 1 = Lako, 2 = Srednje, 3 = Teško (za Višu ili nižu i Bingo uvijek 2; stupce `rating`, `rating_n` ne upisuj).
   - `status` uvijek `'draft'`, osim ako admin izričito kaže da odmah objaviš (`'active'`).
   - Ne mijenjaj i ne briši postojeće zapise bez izričitog zahtjeva.
5. Na kraju javi koliko si dodao i po težinama.

## Publika i težina

- **Publika su iskusni kvizaši** i ljudi koji podrobno prate nogomet. Opće poznate stvari su im dosadne.

**Letvica težine:**
- Lako (1) = otprilike 70 % ekipe iskusnih kvizaša to zna.
- Srednje (2) = otprilike polovica ekipe zna.
- Teško (3) = zna 15–30 % ekipe; netko će reći „to sam znao!”, ali većina ne.

**Zabranjeno:**
- Ono što zna svaki navijač: Zlatne lopte i rekordi Messija i Ronalda, godine osnutka velikih klubova (Barcelona, Real, Juventus…), broj LP Reala/Milana, prvi SP 1930., Istanbul 2005., Fergusonov odlazak, Zidaneov udarac glavom i slično.
- Uljez po očitom pravilu (država, grad, liga) koji se riješi u sekundi.
- Lanac kroz najslavnije igrače (Ronaldo, Messi, Ibrahimović…) kao poveznice.

**Fokus:**
- Sva razdoblja od 1990. do danas, ravnomjerno – 2010-e i 2020-e jednako kao 90-e i 2000-e (povijest prije 1990. kad je zanimljivo).
- Što je novije, to dublje ispod površine: za zadnjih 10-ak godina ne pitaj o zvijezdama i velikim naslovima nego o manje poznatim igračima, transferima, golovima i detaljima – svježe je, pa i manje poznato znalci prate.
- Kultni igrači, „putnici” po ligama, igrači koji su bljesnuli pa nestali, treneri.
- Niže europske lige (Portugal, Nizozemska, Belgija, Škotska, Grčka, Turska, Rusija) i Balkan: HNL, BiH, Srbija, Slovenija, bivša Jugoslavija.
- Hrvati i regija da, ali ne u svakom zapisu: otprilike četvrtina do trećina, ostalo strani igrači, klubovi i događaji.
- Detalji koje znaju oni koji su gledali: tko je zabio, tko je promašio penal, kome je to bio jedini trofej.

- Kad težina nije zadana: otprilike 20 % lakih, 40 % srednjih, 40 % teških – ali po gornjoj letvici, ne po letvici povremenog navijača.
- Opći ukus ekipe je u dokumentu **Profil pitanja** (claude/profil-pitanja.md): balkanske veze gdje su prirodne,
  igrači barem srednje poznati. Za igre vrijede sva razdoblja do danas (gore).
- Težinu koju upišeš aplikacija koristi samo kao početnu. AI je sam procijeni čim stigne (`rating`, ne diraj ga),
  a onda je odgovori igrača sami ispravljaju. Igrači dobivaju sadržaj oko svoje razine.

**Payload** je JSON točno kako je opisano (bez polja "diff" – težina ide u stupac `difficulty`).

## ⬆️ Viša ili niža – `game = 'visanize'`

Igrač vidi broj za jedan pojam i pogađa je li broj sljedećeg pojma iz iste kategorije veći ili manji. Igra jednu kategoriju po partiji.

**Payload:** `{ "cat": "šifra kategorije", "label": "pojam", "value": broj, "title"?: "naslov nove kategorije", "unit"?: "jedinica", "more"?: "Više", "less"?: "Manje" }`

**Pravila:**
- Postojeće kategorije: "osnovan" (Godina osnutka kluba), "stadion" (Kapacitet stadiona), "zkop" (Golovi dobitnika Zlatne kopačke u sezoni), "repgolsv" (Golovi za reprezentaciju (umirovljeni)), "repgol" (Golovi za Hrvatsku), "repnast" (Nastupi za Hrvatsku). Za novu kategoriju smisli kratku šifru i u SVAKI zapis te kategorije stavi "title" i "unit" (po želji "more"/"less", npr. "Kasnije"/"Ranije" za godine).
- Brojevi moraju biti točni i provjerljivi, stanje zaključno s 2025. (za stvari koje se mijenjaju napiši to u "title").
- Jedna kategorija treba barem 15 pojmova s raznolikim brojevima. Kategorije s malim brojevima (naslovi i trofeji 1–5, npr. naslovi LP, Zlatne lopte, naslovi SP) se ne koriste: previše jednakih, a općepoznate su. Za igrače koji još igraju brojevi se mijenjaju – uzimaj umirovljene.
- Za znalce su najbolje kategorije s BLISKIM brojevima: nastupi za reprezentaciju, golovi za reprezentaciju, golovi ili nastupi u LP, kapacitet stadiona, nastupi u ligi za klub. Ne iznosi transfera (izvori se ne slažu). Brojke se uzimaju s Wikipedije.

**Težina:** Težina se ne upisuje – ovdje je težina razlika između dva broja (igra je sama slaže).

**Primjer payloada:**
```json
{
  "cat": "repgol",
  "title": "Golovi za reprezentaciju",
  "unit": "golova za reprezentaciju",
  "label": "Davor Šuker",
  "value": 45
}
```

## 📅 Redoslijed – `game = 'redoslijed'`

Igrač dobije 4 nogometna događaja i slaže ih od najstarijeg prema najnovijem.

**Payload:** `{ "label": "kratak opis događaja", "year": godina }`

**Pravila:**
- Opis kratak (do ~70 znakova), jednoznačan i bez godine u tekstu.
- Raznolikost: finala manjih natjecanja, transferi, debiji, smjene trenera, rekordi, SP/EP kvalifikacije, HNL, BiH, regija.
- Najteže je kad su događaji blizu u vremenu (isto desetljeće ili iste godine) – zato puno događaja iz svakog desetljeća, od 1990-ih do danas.
- Godina mora biti točna.

**Težina:** 1 = ~70 % ekipe zna godinu otprilike, 2 = ~50 %, 3 = 15–30 % (događaj je poznat, ali ga je teško smjestiti u godinu).

**Primjer payloada:**
```json
{
  "label": "Hajduk u četvrtfinalu Lige prvaka protiv Ajaxa",
  "year": 1995
}
```

## 🕵️ Uljez – `game = 'uljez'`

Igrač dobije 4 pojma: tri imaju nešto zajedničko, jedan je uljez. Nakon odgovora vidi objašnjenje.

**Payload:** `{ "options": ["A", "B", "C", "D"], "odd": indeks uljeza 0–3, "why": "kratko objašnjenje" }`

**Pravila:**
- Mora postojati JEDAN jasan uljez – provjeri da se ne može tvrditi da je neki drugi pojam uljez po nekom drugom pravilu.
- "why" u jednoj rečenici objasni što tri pojma dijele (i zašto uljez ne).
- Raznolikost: klubovi, igrači, treneri, stadioni, reprezentacije, trofeji.

**Težina:** 1 = ~70 % ekipe riješi (treba znati karijeru ili trofej, ne državu/ligu), 2 = ~50 %, 3 = 15–30 % (zamka: sva četiri izgledaju kao da pripadaju).

**Primjer payloada:**
```json
{
  "options": [
    "Boban",
    "Bokšić",
    "Šuker",
    "Asanović"
  ],
  "odd": 3,
  "why": "Boban (Milan 1994.), Bokšić (Marseille 1993.) i Šuker (Real 1998.) osvojili su Ligu prvaka; Asanović nije."
}
```

## 🧩 Veze – `game = 'veze'`

16 pojmova treba razvrstati u 4 skupine po 4 koje imaju nešto zajedničko. Svaki dan je jedna slagalica za sve.

**Payload:** `{ "groups": [ { "name": "što ih veže", "items": ["a","b","c","d"] } ×4 ] }`

**Pravila:**
- Svih 16 pojmova različito; svaki pojam smije točno pripadati samo SVOJOJ skupini.
- Najbolje slagalice imaju „crvene haringe”: pojam koji izgleda kao da pripada drugoj skupini (npr. Milan kao grad i kao klub).
- Skupine poredaj od najlakše do najteže. Pojmovi kratki (prezime ili kratko ime kluba).

**Težina:** 1 = ~70 % ekipe riješi bez greške, 2 = ~50 %, 3 = 15–30 % (teške veze, crvene haringe u svakoj skupini).

**Primjer payloada:**
```json
{
  "groups": [
    {
      "name": "Engleski stadioni",
      "items": [
        "Anfield",
        "Old Trafford",
        "Emirates",
        "Stamford Bridge"
      ]
    },
    {
      "name": "Talijanski klubovi",
      "items": [
        "Milan",
        "Inter",
        "Juventus",
        "Napoli"
      ]
    },
    {
      "name": "Zlatna kopačka na SP-u",
      "items": [
        "Šuker",
        "Klose",
        "Kane",
        "Mbappé"
      ]
    },
    {
      "name": "Treneri s barem 3 naslova LP",
      "items": [
        "Ancelotti",
        "Zidane",
        "Paisley",
        "Guardiola"
      ]
    }
  ]
}
```

## 🎱 Bingo (igrači) – `game = 'bingo'`

Igrač dobiva igrače jednog po jednog i stavlja ih na ploču s kategorijama (klub, liga, reprezentacija, trofej, pozicija).

**Payload:** `{ "name": "Ime Prezime", "nat": "šifra reprezentacije", "wiki"?: "točan naslov članka na engleskoj Wikipediji" }`

**Pravila:**
- Upisuje se ime igrača kako ga ljudi znaju ("name") i njegova seniorska reprezentacija ("nat": hr, br, ar, fr, es, de, it, en, pt, nl ili dvoslovna ISO šifra malim slovima; wa Wales, sc Škotska). Reprezentacija služi kao zaštita: ako Wikipedija nađe imenjaka iz druge države, igrač ide na pregled umjesto u igru.
- Kad ime ima imenjake (Luis Suárez, Ronaldo, Emerson, Anderson…), dodaj "wiki" s točnim naslovom članka na engleskoj Wikipediji.
- Klubove, lige, reprezentaciju, poziciju i trofeje aplikacija sama čita s Wikipedije i provjerava na Wikidati – ne piši ih.
- Nakon upisa iz chata Claude pokrene provjeru (otvori /admin/ai-igre?provjeri=1 i pričeka da završi) i s adminom pregleda rezultat. Kad se izvori slože, podaci se upišu i igrač čeka objavu; inače ide na pregled. U igru ide tek kad ga admin objavi.
- Publika su znalci: osim zvijezda dodaj i kultne igrače, regionalne putnike i solidne reprezentativce (vidi Profil pitanja). Igrač mora imati članak na engleskoj Wikipediji.

**Težina:** Težina se ne upisuje (procjenjuje se sama).

**Primjer payloada:**
```json
{
  "name": "Luka Modrić",
  "nat": "hr"
}
```

## 🔗 Lanac – `game = 'lanac'`

Igrač povezuje dva nogometaša preko suigrača (isti klub ili ista reprezentacija u isto vrijeme). Svaku poveznicu koju upiše provjerava AI, pa smije upisati bilo kojeg igrača.

**Payload:** `{ "start": "Ime Prezime", "target": "Ime Prezime", "path": ["start", "…suigrači…", "target"] }`

**Pravila:**
- Start i cilj NIKAD nisu bili suigrači (ni u klubu ni u reprezentaciji).
- "path" je jedan ispravan, što kraći put: svaka dva susjedna igrača bila su suigrači u isto vrijeme. Provjeri svaku poveznicu.
- Igrači barem srednje poznati, da se može smisliti put; razdoblje uglavnom 1990.–danas, s balkanskim vezama gdje je prirodno.
- Najkraći put ne smije ići kroz megazvijezde (Ronaldo, Messi, Ibrahimović…) – inače je prelagano.

**Težina:** 1 = ~70 % ekipe nađe put (jedan igrač između), 2 = ~50 % (dva između ili manje očita veza), 3 = 15–30 % (različita razdoblja/lige, poveznice kultni igrači).

**Primjer payloada:**
```json
{
  "start": "Mario Mandžukić",
  "target": "Alexis Sánchez",
  "path": [
    "Mario Mandžukić",
    "Ivan Perišić",
    "Alexis Sánchez"
  ]
}
```

## 60 sekundi – teme
Teme su u tablici `game_tasks` (`prompt`, `example`, `difficulty` 1–5, `status` 'draft', `source` 'claude'); admin ih objavi u Sadržaj igara → Zadaci.
Tema mora imati barem 10 provjerljivih točnih odgovora i jasan uvjet (bez „najbolji”, „poznati”).

