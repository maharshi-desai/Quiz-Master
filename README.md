# Quiz Master

A lightweight trivia app with an Apple-inspired glass UI, responsive gameplay, and a resilient OpenTDB integration. The project uses zero-build **HTML5, Vanilla JavaScript, and Tailwind CSS**; it runs directly in a modern browser without a package manager or build step.

## Overview & Getting Started

Open `index.html` in a modern browser to start the quiz. No installation or compilation is required. On the first run, the app fetches questions from [OpenTDB](https://opentdb.com/). It saves the latest successful question batch in `localStorage`, so that batch can be used when the API is unavailable or the browser is offline.

Tailwind CSS and Inter are loaded from CDNs for styling and typography. Previously cached questions support offline quiz fallback; initial use and CDN-provided styling still work best with an internet connection.

## Core & Gameplay Features

- **Live discovery controls:** Filter by trivia category, difficulty, and keyword, then sort questions alphabetically or by difficulty. Keyword search checks both question text and answer choices.
- **Timed Mode:** Optionally enable a 15-second limit per question, shown with an animated SVG circular countdown ring. A timeout locks the answer and reveals the correct choice.
- **Streak bonuses:** Correct-answer streaks earn a `1.5x` multiplier from 3 consecutive correct answers and `2x` from 5. Streaks reset after an incorrect answer or timeout.
- **50/50 lifeline:** Remove two incorrect choices once per round. It is unavailable for questions with fewer than four choices.
- **Round analytics:** Review a difficulty-weighted score, average answer time, category accuracy, and achievements when the round ends.
- **Lifetime Stats:** A glassmorphic Stats modal stores games played, total answers, overall accuracy, best streak, and category accuracy in `localStorage`. Resetting stats requires confirmation.
- **Adaptive appearance:** Switch between dark and light themes. Frosted glass surfaces, subtle transitions, and responsive layouts carry through the filters, quiz, analytics, and stats modal.

## Higher-Order Functions (HOFs) Architecture

The app uses array methods and composable predicates to keep question processing and round summaries declarative:

- **`.map()` — normalize and render:** Normalize OpenTDB results into quiz question objects, hydrate category choices, and render answer controls.
- **Curried predicates with `.every()` — filter composition:** `byCategory(category)`, `byDifficulty(difficulty)`, and `bySearchTerm(term)` each return a question predicate. The pipeline keeps questions that satisfy every predicate.
- **`.find()` — answer search:** `bySearchTerm` searches the answers array and matches a keyword against any choice as well as the question text.
- **`.sort()` — ordering:** Sort by question text or by an explicit difficulty mapping (`easy: 1`, `medium: 2`, `hard: 3`).
- **`.reduce()` — round analytics:** Calculate multiplier-adjusted difficulty-weighted score (`easy: 10`, `medium: 20`, `hard: 30` base points), average answer time, and per-category accuracy totals.
- **`.some()` and `.every()` — achievements:** Award Speed Demon when at least one answer is quick, Flawless Victory when every answer is correct, and Hardcore Challenger when every hard question answered is correct and the round included a hard question.

## API Resilience & Accessibility

- **OpenTDB session tokens:** Request a session token from `api_token.php?command=request` and retain it in `sessionStorage` to reduce duplicate questions. A `response_code: 4` response automatically resets the token and retries.
- **Rate-limit protection:** A `response_code: 5` response starts an enforced five-second fetch lock with a visible countdown and disabled fetch controls.
- **Safe entity decoding:** Decode API text with `DOMParser`; render question and answer content as text rather than interpreting API strings as HTML.
- **Offline batch fallback:** Store the last successful batch in `localStorage` and use it if a later API request fails.
- **Keyboard navigation:** Use `1`–`4` or `A`–`D` to select an enabled answer, `Enter` or `Space` to advance after answering, and `Escape` to close the Stats modal. Shortcuts are ignored while a form field is focused or the modal is open.
- **Screen-reader feedback:** A polite live region announces answer results, activated streak multipliers, and round completion without announcing each timer tick. Controls expose pressed and disabled states.
- **Motion sensitivity:** Correct-answer pulses and incorrect/timeout shakes are enabled only when `prefers-reduced-motion: no-preference` applies.

## Browser Storage

Quiz Master uses browser storage locally:

| Storage | Purpose |
| --- | --- |
| `sessionStorage` | OpenTDB session token |
| `localStorage` | Latest successful question batch and lifetime player stats |

Clearing site data removes the saved batch and lifetime stats. No account or server-side profile is required.
