# 03 CGP engine: the (1 + λ) strategy in the run layer

Status: resolved
Type: task
Blocked by: 02
Spec: ../spec.md

## What to build

The random start, point mutation with recorded draws, the (1 + λ) selection with ties and neutral drift, events for the stages mutation, evaluation and selection, the stop criteria, and the `Algorithm` implementation.

## Done when

- The events replay to the states; the draw order is as the spec says.
- Seeded runs are identical by micro-step, stage, generation and playback tier; mutation off draws nothing.
- The measured solve rates over seeds 1 to 100 are recorded.

## Comments

## Answer

`src/engine/cgp/evolution.ts`: the (1 + λ) strategy as the run layer's `Algorithm` (stages mutation, evaluation, selection), its defaults, the validation of the parameters in words, and `sameProgram` for telling a silent mutation from a new program.

- 25 tests with scripted random draws, so every decision is worked by hand: the start, mutation (including that a new value is never the old one and that mutation off draws nothing), the four verdicts, the four selection outcomes, the tie draw, stops, parameters waiting for the next generation, and that micro-steps, stages, generations and all four playback tiers make the same run.
- Order of draws: all children are mutated first, then evaluated (no draws), then one draw only if several children tie for best.
- Mutation checks: 13 mutants; one survived the first run (a change to only the second connection of a node in use), now covered, and all 13 are caught.
- `npm run check` clean; 2,456 unit tests pass. The end-to-end suite runs with ticket 04, the first that touches the app.

Measured through this engine, seeds 1 to 100, at most 2000 generations, 3 × 6 nodes, 4 children, mutation 0.05 (share solved and median generation of the solved runs), the same shares the mock's separate engine gave:

| Task | accepting equals | refusing equals |
|---|---|---|
| quadratic | 100% (81) | 93% (57) |
| quartic | 78% (607) | 36% (566) |
| sextic | 30% (923) | 3% (1841) |
| half adder | 100% (31) | 98% (66) |
| 3-bit parity | 100% (98) | 89% (224) |
| full adder | 86% (676) | 14% (697) |
| parity without XOR | 24% (1091) | 3% (745) |
| full adder without XOR | 7% (1084) | 0% |

Quartic, accepting equals: mutation 0.02 solves 47%, 0.1 solves 87%; 1 × 10 nodes 61%, 5 × 10 nodes 78%. (The mock also tried 1 × 18, which the app's limit of 10 columns does not allow.)

Demo seeds on the default grid: quartic 42 solves in generation 229, parity 7 in 95, half adder 14 in 79, full adder 5 in 225.
