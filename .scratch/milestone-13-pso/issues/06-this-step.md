# 06 This step: move, evaluate, share

Status: resolved
Type: task
Blocked by: 05
Spec: ../spec.md

## What to build

The step panel: the start; a move (the formula with w, c₁, c₂; x, v, p, g, r₁, r₂, the three parts, the new v and x; each wall or limit in words; the note when r₁ differs between x and y); an evaluation (now and the personal best, the strict rule, kept or replaced, or outside and not evaluated); the share (the swarm best, or on the ring who changes whom they follow; the best so far).

## Done when

- Every number shown is the engine's (view-model tests against hand-worked cases).
- Stepping through a whole iteration shows each kind (end-to-end).

## Comments

## Answer

`StepPanel.svelte`, with the view model `step-model.ts`. It reuses the colony's step-panel styles, which are now shared between the two.

- **The start**:
  - the formula with w (and "falling to …" when w falls), c₁ and c₂;
  - how the particles are placed;
  - which best everyone follows;
  - the three stages of an iteration.
- **Entering the moves and entering the evaluation**: what is about to happen, and that the bests stay as they were until the share. These are the extra steps from ticket 03.
- **A move**:
  - the formula with this iteration's w;
  - a table of x, v, p, g (named "its own p" when a particle follows itself), r₁, r₂, the three parts, the new v (highlighted), new x = x + v, and the place after the walls when a wall acted;
  - each speed limit, absorbing wall, reflecting wall (including "stops at the far wall") and flying out, in words;
  - the note that r₁ is drawn separately for x and y. It appears only when the two differ and p ≠ x, because with p = x there is no cognitive pull to aim.
  - the step taken.
- **An evaluation**: the place and fitness now and of the personal best. Where f is minimised it reads "f = 170 (fitness −170)" and the rule says so. Then the strict rule, and the outcome:
  - better: the personal best moves;
  - not better: it stays (equal counts as not better);
  - outside the bounds: not evaluated.
- **The share**:
  - in the swarm: whose best is the swarm best, and whose it was;
  - on the ring: a table of who changed whom they follow, nine rows at most, then "and n more";
  - a new best so far, or the one kept and the iteration it came from ("from the start" for iteration 0).

Tests:
- 11 view-model tests against hand-worked cases:
  - a move with every row worked by hand;
  - following its own best;
  - each wall and the speed limit, in words and in the table rows;
  - the r₁ note in both cases;
  - better, equal and outside evaluations, and a minimised function;
  - the swarm share;
  - the ring share, with and without changes;
  - entering the moves and the evaluation;
  - a falling w in iteration 3.
- 1 browser test: stepping through an iteration shows start, moves, move, moved, evaluate and share, and the move table's new v is the engine's.
- Mutations: 11 tried, all caught. Three survived the first round (the table rows and the falling w were unchecked); tests were added for them.
- Screenshots looked at: the start, a move, entering the evaluation, an evaluation, the share and a move with flying.
