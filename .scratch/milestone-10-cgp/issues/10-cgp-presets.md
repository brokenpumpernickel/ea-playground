# 10 Presets

Status: resolved
Type: task
Blocked by: 08, 09
Spec: ../spec.md

## What to build

A few presets with a lesson each (neutral drift on and off, a circuit with and without XOR), texts asserted number by number over seeds.

## Done when

- The texts say only what the engine measures, with the caveats.

## Comments

## Answer

Five presets in `src/ui/cgp/presets/` (loader `presets.ts`, drawer section as for the GA). Every number in their texts is asserted against the real engine, for the preset's seed and over seeds 1 to 100 (2000 generations, 3 × 6, 4 children, p = 0.05).

| Preset | Seed | Its run | Seeds 1–100 solved |
| --- | --- | --- | --- |
| Building a formula | 42 | solved at 229; 8 of 18 nodes, `x × (x + 1)` used twice | 78 |
| Drift on: accept equals | 23 | solved at 71 | 86 |
| Drift off: only better | 23 | 1 wrong bit from generation 300 to the limit | 14 (and faster than "on" for 8 seeds) |
| Parity with XOR | 7 | solved at 95; one node is always 0 | 100 |
| Parity without XOR | 7 | 2 wrong bits from generation 229 to the limit | 24 |

The seeds of the two pairs were chosen to show a clear difference; the texts say what the 100 seeds give, so the single run is not read as the rule.

**Top bar:** with a preset loaded, the task name moves from its chip to the line under the title, because there was no room for both chips: "preset: Neutral …" could not tell the two drift presets apart. Measured in the browser for all five, plain and projector.

**Checks:** 11 mutants (including damaging each preset's data), 10 caught; the survivor removes the `.sort()` on the preset files, which Vite already returns sorted. 2,553 unit tests; `npm run check` clean; the whole end-to-end suite (1,127 passed, 57 skipped).
