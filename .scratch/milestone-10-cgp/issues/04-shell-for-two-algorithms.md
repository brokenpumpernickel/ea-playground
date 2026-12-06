# 04 The app shell serves two algorithms

Status: resolved
Type: task
Blocked by: 03
Spec: ../spec.md

## What to build

Split the session into a shared part (cursor, playback, history, notices) and the GA session; add the CGP session; the problem menu gains *Cartesian GP*; the app swaps screens when the algorithm changes; the top bar takes its stages from the session. ADR 0008.

## Done when

- Every GA test passes unchanged apart from lists of menu entries.
- Switching to Cartesian GP and back asks first, as other switches do; stepping, playback, history and shortcuts work on the CGP run.

## Comments

## Answer

`src/ui/session-core.svelte.ts` now holds the cursor, playback, history and notices; the GA session and the new `src/ui/cgp/session.svelte.ts` build on it, and the top bar, transport, history strip and notices depend only on `ShellSession` (ADR 0008). The problem menu lists *Cartesian GP*; choosing it (or leaving it) asks first, then the app builds a new session. The CGP screen is only a placeholder until ticket 05, and has no Parameters button until ticket 09.

- 12 session tests, 3 end-to-end tests of the switch, stepping, playback, history and shortcuts. 8 mutants, all caught.
- 1,094 end-to-end tests: four menu-list assertions gained the seventh entry; nothing else in the GA tests changed. One test (`focus-move`, a card pulled back inside the route map) was already intermittent on the previous commit (7 failures in 30); it now waits for the resize observer and passed 30 of 30, in its own commit.
- `npm run check` clean.
- **Not pushed yet:** pushing deploys the public site, so the UI tickets are committed locally and pushed once the Cartesian GP screen is usable.
