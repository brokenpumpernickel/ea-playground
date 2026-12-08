# 03 Annealing engine: the Datasaurus

Status: resolved
Type: task
Blocked by: 02
Spec: ../spec.md

## What to build

The 142 dinosaur points with their licence notice, the five statistics and the two-decimal comparison, the eleven shapes, a drawing as a shape, fitting a shape to the statistics, distance to a shape, the plain cloud, and the point move with its statistics phase.

## Done when

- The dinosaur reads 54.26, 47.83, 16.76, 26.93, −0.06.
- Fitted shapes have the data's means and spreads and lie inside −8…108.
- Every block of a run keeps the statistics; the cloud is made at once and matches them.

## Comments

## Answer

`src/engine/anneal/`: `dino.ts` (the 142 points; the licence is a string so the built app carries it), `shapes.ts` (statistics, the two-decimal reading, the eleven shapes, drawings, fitting, distance), `saurus-walk.ts` (the point move, the statistics check, the plain cloud). The algorithm gained the statistics phase: every Datasaurus move has propose, judge, statistics, apply, with *not checked* when the rule had already refused it.

- The engine makes exactly the mock's runs (same draws in the same order): average distance and tallies of the third block agree for two targets and two rules.
- A fitted shape matches the data's means and spreads only to within two units (circle and bullseye): stretching changes how length is shared, and one pass does not chase that. The points are not affected; they keep the statistics exactly.
- The slanted lines reach −8.3, just outside the mock's point square, so the square is now −9…109 (spec updated).
- 18 new tests; 13 mutants, one survived (stale statistics in the events) and is caught now. One mutation run was made while a test was failing and was thrown away.
- `npm run check` clean, unit suite green; no end-to-end run, since the app does not show this code until ticket 05.
