# 02 Annealing engine: rules, schedule, landscape and tour

Status: open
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
