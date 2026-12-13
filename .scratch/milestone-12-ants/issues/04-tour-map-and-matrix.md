# 04 The tour: pheromone on the map, and the matrix

Status: resolved
Type: task
Blocked by: 03
Spec: ../spec.md

## What to build

The map with every road drawn by its pheromone, the current ant's tour so far and the depositing tour on top; the n × n matrix ordered along the best tour so far; pointing at a road or a cell lights both; the colour key; values at a bound marked; the map list.

## Done when

- The picture's thicknesses and colours follow the engine's pheromone at every micro-step (view-model tests).
- Pointing links both ways (end-to-end).

## Comments

## Answer

The map draws each road with a thickness and darkness set by its τ against the iteration's largest value. Roads under 3 % are left out unless pointed at. On top are the current ant's tour (with the road home dashed), the finished tours while the ants build, and the depositing tour in green.

The 14 × 14 matrix is ordered along the best tour so far at the iteration's start (the nearest-neighbour tour before there is one), read from city 1 towards its lower neighbour, so the best tour is a band by the diagonal. A deposit outlines its cells both ways, and a value held at a bound is dashed. Pointing at a road lights its two cells, pointing at a cell lights its road, and the note then reads τ(i, j) = ….

Tests:
- 11 model tests, including cell opacities against the engine at every kind of step.
- Browser tests check 91 roads, 182 cells, pointing both ways, opacities against the engine, the 28 cells of a deposit, and a map change to ulysses16.
- 8 mutations. 6 were caught. The other 2 were equivalent (the clamp is always last; the diagonal is always 0), so that code was simplified instead.
