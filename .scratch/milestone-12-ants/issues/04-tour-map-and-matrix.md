# 04 The tour: pheromone on the map, and the matrix

Status: open
Type: task
Blocked by: 03
Spec: ../spec.md

## What to build

The map with every road drawn by its pheromone, the current ant's tour so far and the depositing tour on top; the n × n matrix ordered along the best tour so far; pointing at a road or a cell lights both; the colour key; values at a bound marked; the map list.

## Done when

- The picture's thicknesses and colours follow the engine's pheromone at every micro-step (view-model tests).
- Pointing links both ways (end-to-end).

## Comments
