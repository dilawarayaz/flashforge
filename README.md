# ⚡ FlashForge — Flashcard Maker & Spaced Repetition Study

**Live demo:** https://flashforge-dilawars-projects-825d5766.vercel.app/

Flashcards that remember for you. Build a deck, flip through cards, and an
SM-2-style spaced-repetition schedule sets each review right before you would
forget it — 10 minutes → 1 day → 3 days → weeks. Free, no sign-up, and 100%
private: your cards live only in your browser's localStorage.

## Features

- **Unlimited decks** with emoji + colour themes, due-count badges and mastery bars
- **Smart study sessions** — flip cards, grade Again / Hard / Good / Easy
  (keyboard: Space to flip, 1–4 to grade); "Again" cards return in 10 minutes
  and rejoin the current session
- **Spaced repetition engine** — SM-2-inspired ease factors and intervals,
  six Leitner mastery boxes (New → Mastered)
- **Bulk import** — paste one card per line (`front | back`, `::`, tab, `;`
  or comma), compatible with CSV / Anki / Quizlet exports, with a live
  detected-card count
- **Sample decks included** — JavaScript Interview + Spanish Essentials
- **Stats** — due now, mastered, total reviews, retention %, per-deck mastery
- **Search, edit, delete** cards; tags per card
- **Export** — per-deck CSV, full JSON backup export/import to move devices
- Fully client-side: no API keys, no backend, nothing uploaded

## Tech stack

- Next.js 14 (App Router) + React 18
- TypeScript (strict) — scheduling/import/stats logic in `lib/flash.ts`, unit-tested
- Tailwind CSS
- localStorage persistence

## Run locally

```bash
npm install
npm run dev
# open http://localhost:3000
```

Production build:

```bash
npm run build
npm start
```

Unit tests for the core logic:

```bash
node --experimental-strip-types test-lib.mts
```

## How it works

Your brain forgets on a curve — fast at first, slower after each successful
recall. Grading a card updates its ease factor and interval so the next
review lands just before the forgetting point, which is how a few minutes a
day beats cramming the night before an exam or interview.

---

Built by [Dilawar Ayaz](https://github.com/dilawarayaz) as part of a daily
build-in-public portfolio series.
