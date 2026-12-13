# 06 The grid: landscape, bars, rows and where ants land

Status: resolved
Type: task
Blocked by: 05
Spec: ../spec.md

## What to build

The grid example: the heatmap at the grid's resolution with this iteration's ants, the best so far and the choosing ant; pheromone bars along the axes; the 2 × N rows; the overlay of p(x) · p(y) as rings; the function list and the step panel's grid wording.

## Done when

- Bars, rows and rings follow the engine's pheromone (view-model tests); the overlay's rings sum to the chances.
- The example switch and the overlay work (end-to-end).

## Comments

## Answer

The grid example shows four things:
- **The landscape** at the grid's own resolution, in the app's viridis ramp (brighter is better), with this iteration's ants, the best so far (×) and the deciding ant: a dashed column once x is chosen, a dot once y is.
- **Pheromone bars** below for x and to the left for y. The chosen value is lit, deposits are green and values at a bound are dashed.
- **The 2 × N rows** in the middle panel, with what a deposit adds (Q × q and the grid's lowest and highest fitness).
- **An overlay of rings** for p(x)·p(y): a ring's area is the chance relative to the likeliest point, and points under 5 % of it are left out.

The function list and the example list restart through the notice.

Tests:
- 5 model tests; the rings sum to the chances.
- Browser tests: 41 bars each, the lit x matching the engine's draw, ring counts against the engine, the overlay on and off, and a function and example change.
- Mutations: 4 tried, 3 caught. The 4th exposed a dead field (`start`), which was removed.
