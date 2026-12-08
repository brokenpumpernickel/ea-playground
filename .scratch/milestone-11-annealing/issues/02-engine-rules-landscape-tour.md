# 02 Annealing engine: rules, schedule, landscape and tour

Status: resolved
Type: task
Blocked by: 01
Spec: ../spec.md

## What to build

DOM-free `src/engine/anneal/`: the three acceptance rules, the cooling schedule, the run-layer `Algorithm` (one block per cycle, one stage per move, events per phase), the landscape walker and the tour with the GA's three moves, replaying a block to any phase, defaults, validation in words, warnings and setup differences.

## Done when

- Hand-worked probabilities and temperatures; hand-worked moves on a small map and a landscape.
- The draw is made only when 0 < p < 1; the same seed gives the same run; events regenerated from a snapshot are the same.
- Replaying the events of a block ends in the block's final state.

## Comments

## Answer

`src/engine/anneal/`: the three rules and the cooling schedule (`rules.ts`), the problem interface and the normal step (`walk.ts`), the landscape walker, the tour walker, and the run-layer algorithm with replay, defaults, validation and warnings (`annealing.ts`).

- A block is a cycle, a move a stage (`m1`, `m2` …), and propose, judge, apply are its micro-steps 0, 1, 2.
- The tour moves are now one helper (`src/engine/tour-move.ts`) that GA mutation uses too, so they cannot drift apart; the mutation tests pass unchanged.
- A move that changes nothing has its own outcome, *equal*: with the whole tour turned round it would otherwise have been called better.
- A tour's Metropolis temperature follows the length of the map's roads (berlin52: 200 to 2, as in the mock).
- 33 new tests with hand-worked moves; 15 mutants, five of which survived the first run (all at Δ = 0, u = p or a repeated apply) and are caught now.
- `npm run check` clean, unit suite green. The end-to-end suite is not rerun here: the app does not show this code until ticket 05.
