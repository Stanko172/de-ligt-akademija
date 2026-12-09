# Sadržaj igara – upute za Claude

Ovaj dokument kaže kako dodavati sadržaj za igre u aplikaciji De Ligt Akademija izravno u bazu
(Supabase projekt `mgtsxzhtijejmppmqcsg`). Admin ga pregleda i objavi u Upravljanje → Sadržaj igara.

## Kako dodati

1. **Pročitaj što već postoji** da ne ponavljaš:
   `select id, difficulty, status, payload from game_items where game = '<igra>' and status <> 'archived';`
2. **Napiši zapise** po formatu i pravilima igre (ispod). Svaku činjenicu provjeri; ako nisi siguran, izostavi.
3. **Spremi kao skice**:
   `insert into game_items (game, payload, difficulty, status, source) values ('<igra>', '<payload json>'::jsonb, <1–3>, 'draft', 'claude');`
   - `difficulty`: 1 = Lako, 2 = Srednje, 3 = Teško (za Višu ili nižu i Bingo uvijek 2; stupce `rating`, `rating_n` ne upisuj).
   - `status` uvijek `'draft'`, osim ako admin izričito kaže da odmah objaviš (`'active'`).
   - Ne mijenjaj i ne briši postojeće zapise bez izričitog zahtjeva.
4. Na kraju javi koliko si dodao i po težinama.

## Publika i težina

- **Publika su iskusni kvizaši** i ljudi koji podrobno prate nogomet. Opće poznate stvari su im dosadne;
  „Lako” znači lako za znalca. Kad nije zadana težina, piši otprilike 20 % lakih, 40 % srednjih, 40 % teških.
- Opći ukus ekipe je u dokumentu **Profil pitanja** (claude/profil-pitanja.md): najbolje prolazi razdoblje
  otprilike 1994.–2015., balkanske veze gdje su prirodne, igrači barem srednje poznati.
- Težinu koju upišeš aplikacija koristi samo kao početnu. AI je jednom dnevno procijeni (`rating`, ne diraj ga),
  a onda je odgovori igrača sami ispravljaju. Igrači dobivaju sadržaj oko svoje razine.

**Payload** je JSON točno kako je opisano (bez polja "diff" – težina ide u stupac `difficulty`).

## ⬆️ Viša ili niža – `game = 'visanize'`

Igrač vidi broj za jedan pojam i pogađa je li broj sljedećeg pojma iz iste kategorije veći ili manji. Igra jednu kategoriju po partiji.

**Payload:** `{ "cat": "šifra kategorije", "label": "pojam", "value": broj, "title"?: "naslov nove kategorije", "unit"?: "jedinica", "more"?: "Više", "less"?: "Manje" }`

**Pravila:**
- Postojeće kategorije: "lp" (Naslovi prvaka Europe), "zlatna" (Zlatne lopte), "sp" (Naslovi prvaka svijeta), "osnovan" (Godina osnutka kluba). Za novu kategoriju smisli kratku šifru i u SVAKI zapis te kategorije stavi "title" i "unit" (po želji "more"/"less", npr. "Kasnije"/"Ranije" za godine).
- Brojevi moraju biti točni i provjerljivi, stanje zaključno s 2025. (za stvari koje se mijenjaju napiši to u "title").
- Jedna kategorija treba barem 15 pojmova s raznolikim brojevima (ne svi 1 ili 2).

**Težina:** Težina se ne upisuje – ovdje je težina razlika između dva broja (igra je sama slaže).

**Primjer payloada:**
```json
{
  "cat": "lp",
  "label": "Real Madrid",
  "value": 15
}
```

## 📅 Redoslijed – `game = 'redoslijed'`

Igrač dobije 4 nogometna događaja i slaže ih od najstarijeg prema najnovijem.

**Payload:** `{ "label": "kratak opis događaja", "year": godina }`

**Pravila:**
- Opis kratak (do ~70 znakova), jednoznačan i bez godine u tekstu.
- Raznolikost: finala, transferi, rekordi, osnutci, SP/EP, HNL i hrvatska reprezentacija.
- Godina mora biti točna.

**Težina:** 1 = poznato gotovo svima, 2 = pravi navijač zna, 3 = za znalce (manje poznati događaji ili teško smjestiti u vrijeme).

**Primjer payloada:**
```json
{
  "label": "„Čudo u Istanbulu” – Liverpool protiv Milana",
  "year": 2005
}
```

## 🕵️ Uljez – `game = 'uljez'`

Igrač dobije 4 pojma: tri imaju nešto zajedničko, jedan je uljez. Nakon odgovora vidi objašnjenje.

**Payload:** `{ "options": ["A", "B", "C", "D"], "odd": indeks uljeza 0–3, "why": "kratko objašnjenje" }`

**Pravila:**
- Mora postojati JEDAN jasan uljez – provjeri da se ne može tvrditi da je neki drugi pojam uljez po nekom drugom pravilu.
- "why" u jednoj rečenici objasni što tri pojma dijele (i zašto uljez ne).
- Raznolikost: klubovi, igrači, treneri, stadioni, reprezentacije, trofeji.

**Težina:** 1 = očito (liga/država), 2 = treba znati karijeru ili trofej, 3 = zamka (sva četiri izgledaju slično).

**Primjer payloada:**
```json
{
  "options": [
    "Ajax",
    "PSV",
    "Anderlecht",
    "Feyenoord"
  ],
  "odd": 2,
  "why": "Anderlecht nije nizozemski klub."
}
```

## 🧩 Veze – `game = 'veze'`

16 pojmova treba razvrstati u 4 skupine po 4 koje imaju nešto zajedničko. Svaki dan je jedna slagalica za sve.

**Payload:** `{ "groups": [ { "name": "što ih veže", "items": ["a","b","c","d"] } ×4 ] }`

**Pravila:**
- Svih 16 pojmova različito; svaki pojam smije točno pripadati samo SVOJOJ skupini.
- Najbolje slagalice imaju „crvene haringe”: pojam koji izgleda kao da pripada drugoj skupini (npr. Milan kao grad i kao klub).
- Skupine poredaj od najlakše do najteže. Pojmovi kratki (prezime ili kratko ime kluba).

**Težina:** 1 = sve skupine očite, 2 = jedna-dvije zamke, 3 = teške veze i puno zamki.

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

Igrač dobiva igrače jednog po jednog i stavlja ih na ploču s kategorijama (klub, reprezentacija, trofej, pozicija).

**Payload:** `{ "name": "Ime Prezime", "nat": "šifra države", "clubs": ["šifre klubova"], "leagues": ["šifre liga"], "trophies": ["šifre trofeja"], "pos": "gk" | "def" | "" }`

**Pravila:**
- Klubovi – navedi SVE iz ovog popisa za koje je igrao seniorski (i posudbe sa službenim nastupima), ostale izostavi: rma Real Madrid, bar Barcelona, bay Bayern, juv Juventus, mil Milan, int Inter, mun Man United, che Chelsea, liv Liverpool, ars Arsenal, psg PSG, atm Atlético, bvb Dortmund, mci Man City, aja Ajax, din Dinamo Zagreb, haj Hajduk, por Porto, ben Benfica, rom Roma, laz Lazio, nap Napoli, val Valencia, sev Sevilla, tot Tottenham, s04 Schalke, mon Monaco, om Marseille, gal Galatasaray, fen Fenerbahçe, fio Fiorentina, par Parma, wol Wolfsburg, lev Leverkusen, psv PSV.
- Lige – SVE u kojima je igrao seniorski: en (Premier ligi), es (La Ligi), it (Serie A), de (Bundesligi), fr (Ligue 1), hr (HNL-u), tr (Turskoj), ru (Rusiji), us (MLS-u), as (Aziji), pt (Portugalu), nl (Nizozemskoj). „as” = bilo koja azijska liga (Kina, Japan, Koreja, Saudijska Arabija, Katar, UAE…).
- Podaci moraju biti POTPUNI: igra pita „je li igrao za X” – ako klub ili liga fali, igrač će biti krivo ocijenjen. Ako nisi siguran za cijelu karijeru, izostavi igrača.
- Publika su znalci: osim zvijezda dodaj i kultne igrače, regionalne putnike i solidne reprezentativce (vidi Profil pitanja).
- Države: hr, br, ar, fr, es, de, it, en, pt, nl – za ostale napiši dvoslovnu ISO šifru malim slovima.
- Trofeji kao igrač: ucl, wc, euro, ballon, el (ucl = Kup prvaka/LP, wc = SP, euro = EP, ballon = Zlatna lopta, el = Kup UEFA/EL).
- "pos": "gk" za vratare, "def" za braniče, inače prazno. Svi klubovi u karijeri iz popisa moraju biti navedeni (i posudbe sa službenim nastupima).

**Težina:** Težina se ne upisuje.

**Primjer payloada:**
```json
{
  "name": "Luka Modrić",
  "nat": "hr",
  "clubs": [
    "din",
    "tot",
    "rma",
    "mil"
  ],
  "leagues": [
    "hr",
    "en",
    "es",
    "it"
  ],
  "trophies": [
    "ucl",
    "ballon"
  ],
  "pos": ""
}
```

## 🔗 Lanac – `game = 'lanac'`

Igrač povezuje dva nogometaša preko suigrača (isti klub ili ista reprezentacija u isto vrijeme). Svaku poveznicu koju upiše provjerava AI, pa smije upisati bilo kojeg igrača.

**Payload:** `{ "start": "Ime Prezime", "target": "Ime Prezime", "path": ["start", "…suigrači…", "target"] }`

**Pravila:**
- Start i cilj NIKAD nisu bili suigrači (ni u klubu ni u reprezentaciji).
- "path" je jedan ispravan, što kraći put: svaka dva susjedna igrača bila su suigrači u isto vrijeme. Provjeri svaku poveznicu.
- Igrači barem srednje poznati, da se može smisliti put; razdoblje uglavnom 1990.–danas, s balkanskim vezama gdje je prirodno.

**Težina:** 1 = jedan igrač između, poznata imena; 2 = dva igrača između ili manje očita veza; 3 = tri između ili različita razdoblja/lige.

**Primjer payloada:**
```json
{
  "start": "Zlatan Ibrahimović",
  "target": "Kylian Mbappé",
  "path": [
    "Zlatan Ibrahimović",
    "Marco Verratti",
    "Kylian Mbappé"
  ]
}
```

## 60 sekundi – teme
Teme su u tablici `game_tasks` (`prompt`, `example`, `difficulty` 1–5, `status` 'active', `source` 'admin').
Tema mora imati barem 10 provjerljivih točnih odgovora i jasan uvjet (bez „najbolji”, „poznati”).

