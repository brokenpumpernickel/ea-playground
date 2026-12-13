# 01 The ant colony mock

Status: resolved
Type: review
Blocked by: —
Spec: ../spec.md

## What to build

A clickable mock at 1920×1080 of the ant colony screen for both examples (the solution with its pheromone, the pheromone matrix, the step being looked at, the run over time), running a real small ant colony, with the decisions to review (`../mock/README.md`).

## Done when

- The instructor has reviewed the mock and decided.

## Comments

Built. Screenshots in `../mock/screenshots/`, no page errors. `../mock/smoke.mjs` checks that stepping back retraces the screens across iterations (both examples), that evaporation and the deposits add up exactly to the next iteration's pheromone, that the choice probabilities sum to 1, and that MAX–MIN keeps every value within its bounds; all pass. The measurements changed three things agreed in the grill, put back to the instructor as decisions 4 (colour scale), 6 (grid size 41) and 10 (presets 6 and 8).

## Answer

Reviewed: "Yes to all, go ahead". All eleven decisions of `../mock/README.md` stand as recommended; they are folded into `../spec.md`, which lists tickets 02 to 11.
