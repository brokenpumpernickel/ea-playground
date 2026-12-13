# 07 The run over time

Status: resolved
Type: task
Blocked by: 05
Spec: ../spec.md

## What to build

The chart of tour length (or q): best so far, iteration best, iteration mean, the nearest-neighbour length and the optimum; the λ-branching chart, with the note under the bounds; pictures of the pheromone at chosen iterations; clicking a chart or a picture goes to that iteration.

## Done when

- The series are the engine's (view-model tests); jumping works (end-to-end).

## Comments

## Answer

The panel along the bottom has three parts:
- **A chart of tour length** (or q on the grid): best so far, iteration best and iteration mean, against the nearest-neighbour tour and the optimum (or the best grid point, q = 1, with ticks 0 to 1). A line marks the current iteration.
- **The λ-branching chart**, from all choices open at iteration 0 down to its floor (2 on a map, 1 on a grid), with a caption giving the current value. With the bounds on, the caption adds that the bounds keep every choice possible, not this number up.
- **Pictures of the pheromone** at iterations 1, 5, 10, 25 and the last recorded: roads on a map, two rows on a grid, each with that iteration's best so far.

Clicking a chart goes to the end of the iteration under the pointer (past the recorded ones, nothing happens). Clicking a picture goes to its iteration.

Tests:
- 6 model tests on the engine's runs.
- Browser tests check the pictures' iterations and values against the engine, the reference lines, the λ caption, and jumping from a picture and from the chart.
- Mutations: 5 tried, 4 caught. The 5th showed that a line forcing the grid's top to 1 was redundant, so it was removed.
