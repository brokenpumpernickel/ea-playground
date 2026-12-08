# 04 Run layer and shell for a third algorithm

Status: resolved
Type: task
Blocked by: 02
Spec: ../spec.md

## What to build

The run layer and history strip carry a cycle of 1,000 stages cheaply. The top bar, transport, history strip and notices take their words (generation, stage, micro-step), heading and ribbon position from the session, with the present words as the default. ADR 0009.

## Done when

- GA and CGP screens read exactly as before (their tests untouched and green).
- A run of 300 cycles of 1,000 stages builds its history bar without lines finer than can be seen, and equal layouts are held once.

## Comments

## Answer

- **Run layer.** Stages are found by name through a map, cycles shaped alike share one layout, and the cursor moves are computed instead of listing every position of a cycle. A view of a 1,000-move block no longer does work that grows with the square of the moves.
- **History bar.** Stage ticks closer than 2.5 px are left out; it reads the run's layouts instead of copying them.
- **Shell.** `ShellWords` (block/move/step against generation/stage/micro-step), and optionally a heading, a ribbon position and a spoken position from the session; the defaults are the words as they were.
- ADR 0009 records the mapping.
- 7 new tests; 9 mutants, one survived (layouts differing only in micro-steps) and is caught now. One mutant hung the tests (Stage never advancing); the mutation script now gives each mutant a time limit.
- `npm run check` clean, 2,615 unit tests, whole end-to-end suite 1,159 passed (59 skipped), so GA and CGP read as before.
