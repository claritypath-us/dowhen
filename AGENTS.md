# DOWHEN

Svelte 5 + Vite + TypeScript + Tailwind v4 SPA, hash routing, PWA, GitHub Pages
(`base: '/dowhen/'`). No backend.

## Exceptions to the codebox defaults

- Svelte, not React (matches TAXFLOW and SURYA VADYAAR).

## Rules for changes

- The main path stays simple: tick activities, see the shaded week, open a day, tap
  an hour, add it to their calendar (Google, Microsoft or Yahoo page, no sign-in). Never show criteria, scores or readings there;
  they belong only in the activity editor.
- Criteria live in `src/activities.yml`, never in code. People's own activities use
  the same format, are stored in their profile, and replace a built-in by id.
  `engine/catalog.ts` checks both; its messages are shown to people editing YAML.
- A new condition needs its id in `engine/types.ts`, an entry in
  `engine/factors.yml`, and a series in `weather.ts` or `engine/score.ts`.
- `src/lib/engine/` is pure TypeScript: no DOM, storage or network.
- A "must" caps an hour's score, and an hour whose "must" has no forecast scores 0.
- A calendar day runs 6 AM to 6 AM (`src/config.yml`), so a night stays whole.
- User data stays in IndexedDB and the backup files people download. Open-Meteo gets
  rounded coordinates only. A calendar provider gets only the events the user adds.
- The Google token stays in memory; never store it. Keep the calendar scope at
  `calendar.events.owned`.
- `npm test`, `npm run check` and `npm run build` must pass.
