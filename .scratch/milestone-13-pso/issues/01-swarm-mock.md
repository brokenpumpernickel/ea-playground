# 01 The particle swarm mock

Status: resolved
Type: review
Blocked by: —
Spec: ../spec.md

## What to build

A clickable mock at 1920×1080 of the particle swarm screen (the landscape with the swarm, the particle in focus, this step, the run over time), running a real small swarm, with the decisions to review (`../mock/README.md`).

## Done when

- The instructor has reviewed the mock and decided.

## Comments

Built. Screenshots in `../mock/screenshots/`, no page errors. `../mock/smoke.mjs` checks that the same seed gives the same run, that the moves are synchronous, that the parts add up to the velocity and x + v to the place, that r₁ and r₂ lie in [0, 1), that the walls and the speed limit hold, that personal bests never get worse, that a particle outside is not evaluated, that each neighbourhood best is its neighbourhood's best, and that stepping back retraces the screens; all pass. The measurements changed four things agreed in the grill, put back to the instructor as decisions 4 (stop within ε off by default), 5 (linear colouring, as the GA), 8 (presets 2, 3, 4, 5, 6 and a new 8) and 9 (the first move has no cognitive pull).

## Answer

Reviewed: "Yes." All nine decisions of `../mock/README.md` stand as recommended; they are folded into `../spec.md`.
