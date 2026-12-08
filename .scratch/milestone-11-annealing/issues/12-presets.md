# 12 Presets

Status: resolved
Type: task
Blocked by: 11
Spec: ../spec.md

## What to build

A few presets across the three examples, each a lesson (including one that fails), with every number in its text asserted against the engine and a caveat where one seed could mislead.

## Done when

- Preset tests fail if a number or claim stops being true.

## Comments

## Answer

Seven presets in the drawer, in pairs that differ by one thing. Every number in their texts is asserted against the engine (`presets*.test.ts`).

| Preset | What happens | Over more seeds |
|---|---|---|
| Two peaks: annealing | ends on the high peak, f = 0.991 | 40 of 100 end there |
| Two peaks: only better | stops on the broad hill, f = 0.600 | 14 of 100 end on the high peak |
| Two peaks: never cooled | visits f = 0.994, ends at f = 0.195 | 99 of 100 visit, 5 end there |
| berlin52: annealing | reaches 7,542, the shortest known | 19 of 30 reach it |
| berlin52: only better | stops at 8,055 (6.8% longer) | none of 30 reaches 7,542 |
| Dino to star | average distance 6.365 → 0.009, statistics unchanged | the paper's rule leaves at most 1 point behind (10 seeds) |
| Dino: only better | 10 points left behind, up to 23 units | 8 to 13 left behind (10 seeds) |

Things to know before teaching with them:

- **"Two peaks: annealing" is a good seed.** Annealing ends on the high peak in only 40 of 100 seeds with these settings. The text says so.
- **Stranded Datasaurus points are not frozen.** I had meant to say they cannot move without changing a statistic; measuring showed a few percent of their closer moves still pass, so they crawl. The text says what was measured.
- All use the examples' usual settings; only the rule (or, for "never cooled", the curve) differs.

Also: with a preset running, its name now takes the line under "Simulated annealing" (it was cut off as a chip), and the example chip stays.

Checks: 11 unit tests, 4 browser tests, 11 mutations (all caught), screenshots.
