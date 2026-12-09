# Upute za rad na repou

- Admin (Stanko) piše hrvatski i želi kratke, jednostavne odgovore.
- **Dokumentacija u `docs/` se održava uz svaku promjenu** (vidi `docs/README.md`):
  - promjena pravila, igre, brojke ili ponašanja → ažuriraj `docs/kako-radi.md` i datum na vrhu;
  - odluka s razlogom → dodaj na vrh `docs/odluke.md` (staru ne briši, označi kao zamijenjenu);
  - promjena formata sadržaja igara (`src/lib/game-content.ts`) → `npm run docs:sadrzaj` i prepiši u Claude projekt (`claude/sadrzaj-igara.md`).
- Promjene baze: nova migracija u `supabase/migrations/`.
- Tajne (ključevi, CRON_SECRET, VAPID) nikad u kod, dokumente ni chat. Upisuje ih admin u Vercel.
- Prije pusha: `npx tsc --noEmit -p .` i `npm test`.
