import { CONTENT, CONTENT_GAMES } from '../src/lib/game-content';
const parts: string[] = [];
parts.push(`# Sadržaj igara – upute za Claude

Ovaj dokument kaže kako dodavati sadržaj za igre u aplikaciji De Ligt Akademija izravno u bazu
(Supabase projekt \`mgtsxzhtijejmppmqcsg\`). Sve što dodaš je skica: admin je pregleda i objavi u Upravljanje → AI za igre. Ništa ne ide u igru bez admina.

## Kako dodati

1. **Pročitaj što već postoji** da ne ponavljaš:
   \`select id, difficulty, status, payload from game_items where game = '<igra>' and status <> 'archived';\`
2. **Napiši zapise** po formatu i pravilima igre (ispod). Svaku činjenicu provjeri; ako nisi siguran, izostavi.
3. **Spremi kao skice**:
   \`insert into game_items (game, payload, difficulty, status, source) values ('<igra>', '<payload json>'::jsonb, <1–3>, 'draft', 'claude');\`
   - \`difficulty\`: 1 = Lako, 2 = Srednje, 3 = Teško (za Višu ili nižu i Bingo uvijek 2; stupce \`rating\`, \`rating_n\` ne upisuj).
   - \`status\` uvijek \`'draft'\`, osim ako admin izričito kaže da odmah objaviš (\`'active'\`).
   - Ne mijenjaj i ne briši postojeće zapise bez izričitog zahtjeva.
4. Na kraju javi koliko si dodao i po težinama.

## Publika i težina

- **Publika su iskusni kvizaši** i ljudi koji podrobno prate nogomet. Opće poznate stvari su im dosadne;
  „Lako” znači lako za znalca. Kad nije zadana težina, piši otprilike 20 % lakih, 40 % srednjih, 40 % teških.
- Opći ukus ekipe je u dokumentu **Profil pitanja** (claude/profil-pitanja.md): najbolje prolazi razdoblje
  otprilike 1994.–2015., balkanske veze gdje su prirodne, igrači barem srednje poznati.
- Težinu koju upišeš aplikacija koristi samo kao početnu. AI je procijeni kad admin to pokrene (\`rating\`, ne diraj ga),
  a onda je odgovori igrača sami ispravljaju. Igrači dobivaju sadržaj oko svoje razine.

**Payload** je JSON točno kako je opisano (bez polja "diff" – težina ide u stupac \`difficulty\`).
`);
for (const g of CONTENT_GAMES) {
  const s = CONTENT[g];
  const ex = (s.example as Record<string, unknown>[]).map((e) => { const { diff, ...rest } = e; void diff; return rest; });
  parts.push(`## ${s.icon} ${s.label} – \`game = '${g}'\`

${s.what}

**Payload:** \`${s.format.replace(/, "diff": 1–3/, '')}\`

**Pravila:**
${s.rules.map((r) => `- ${r}`).join('\n')}

**Težina:** ${s.difficulty}

**Primjer payloada:**
\`\`\`json
${JSON.stringify(ex[0], null, 2)}
\`\`\`
`);
}
parts.push(`## 60 sekundi – teme
Teme su u tablici \`game_tasks\` (\`prompt\`, \`example\`, \`difficulty\` 1–5, \`status\` 'draft', \`source\` 'claude'); admin ih objavi u Sadržaj igara → Zadaci.
Tema mora imati barem 10 provjerljivih točnih odgovora i jasan uvjet (bez „najbolji”, „poznati”).
`);
console.log(parts.join('\n'));
