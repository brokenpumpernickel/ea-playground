# 07 The run over time

Status: resolved
Type: task
Blocked by: 06
Spec: ../spec.md

## What to build

The f chart (best so far, mean now, mean personal best, the optimum drawn), the distance chart (spread and mean speed), pictures of iterations 1, 5, 10, 25 and the last; clicking a chart or a picture goes to the end of that iteration.

## Done when

- The charts' points are the engine's (view-model tests); a click lands on the iteration clicked (end-to-end).

## Comments

## Answer

`TimePanel.svelte`, with the view model `time-model.ts`.

- **The f chart.** It shows best so far (solid), mean now (dashed) and mean personal best (dotted). The line patterns tell the series apart as well as the colours.
  - Values are f itself, so on Himmelblau and Rastrigin the label says "lower is better" and the lines fall.
  - The optimum is drawn as a dotted line with its value ("optimum 1"; the two-peaks top is 1.0003, the broad hill adding a little).
  - An iteration with every particle outside leaves a gap in mean now.
- **The distance chart**: the spread (solid) and the mean speed (dotted), from 0.
- **Both charts**:
  - They run to the iteration limit and stop at the cursor.
  - Inside an iteration, the lines stop at the last finished one and the cursor stands half way.
  - A click goes to the end of the nearest recorded iteration.
- **The pictures**:
  - Iterations 1, 5, 10, 25 and the newest whose end has been seen; "the start" before the first iteration.
  - Each shows the particles on a small picture of the function, with the spread under it.
  - The one the cursor is at the end of is outlined.
  - A click goes to the end of that iteration.
  - The function's picture is now painted by a shared `landscape-thumbnail.ts`, which annealing's panel uses too.

Tests:
- 10 view-model tests, against the engine's states:
  - the three f series, as f;
  - stopping mid-iteration;
  - a minimised function;
  - the gap in mean now;
  - the distance series;
  - the pictures' iterations, places, captions and outline: at the start, inside and at the end of the newest iteration, and back inside an older one;
  - the click rounding.
- 1 browser test:
  - a picture's click lands on its iteration, and the line stops there (6 points for iterations 0–5);
  - a click on the f chart at iteration 8 lands on 8;
  - a click past the newest iteration lands on the newest.
- Mutations: 10 tried, all caught. Two survived the first round (a mark equal to the newest iteration, and the outline inside an iteration); tests were added for them.
- Screenshots looked at:
  - two peaks after 30 iterations, and back at 10 (the swarm settles on the lower hill: useful material);
  - Himmelblau after 40;
  - w = 1.05, where the spread grows and the pictures show the swarm scattering.
