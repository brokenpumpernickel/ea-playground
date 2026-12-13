# 11 Instructor's step-through

Status: open (step-through paused: findings 1–2 fixed and confirmed)
Type: review
Blocked by: 10
Spec: ../spec.md

## What to build

The instructor steps through the milestone in the app.

## Done when

- The instructor's findings are fixed or recorded.

## Comments

### Finding 1: the map at the start is a mess (fixed)

On burma14 at the start, every road has τ0, so every road had the largest share and was drawn at full weight: a tangle of 91 thick lines.

A road's line now measures its pheromone against the least pheromone on any road now (thinnest) and the iteration's scale (thickest). So:
- when every road is equal, the map is an even, thin web, and the key says "the same on every road";
- evaporation still fades the picture, because the scale is fixed for the iteration;
- a deposit still thickens the roads it adds to.

The key reads "thinnest = the least, thicker = more". Tested in `tour-model.test.ts` (3 mutations caught). The matrix and the grid's bars are unchanged.

### Finding 2: the road lit from the matrix hid under the other lines (fixed)

Pointing at a matrix cell lit its road on the map, but the road was drawn among the pheromone lines, under the ant's tour and the depositing tour, so it was often invisible.

It is now drawn after every other line (under the city dots), in the pointing colour with a surface-coloured outline. `aco-tour.spec.ts` checks the drawing order; it fails on the old drawing.

### Paused (2026-12-13)

The instructor confirmed findings 1 and 2 on the live site and stopped for now. Not yet stepped through:
- the update-rule presets;
- the grid example;
- projector and dark mode, scrubbing back, share links.

The ticket stays open until the instructor signs off.
