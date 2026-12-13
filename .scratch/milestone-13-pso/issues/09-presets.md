# 09 Presets

Status: resolved
Type: task
Blocked by: 08
Spec: ../spec.md

## What to build

The presets of the mock's decision 8 as data files, with texts whose every number is measured on the app's engine and asserted by tests.

## Done when

- Each preset loads, changes only what its lesson is about, and its numbers are asserted.

## Comments

## Answer

Eight data files in `src/ui/pso/presets/`, in the share link's format plus name, lesson and look-for. They load as the colony's do: `presets-file.ts` reads and checks one (Node can use it); `presets.ts` gathers them with Vite. The drawer has a Presets section.

| Preset | Seed | Changes | What its text says, measured |
|---|---|---|---|
| Two peaks: the standard swarm | 1 | nothing | settles on the broad hill, f = 0.6, spread 0.001; 5 of 20 seeds find the narrow hill |
| Two peaks: the ring | 3 | topology | finds the narrow hill at iteration 7; 9 of 20 against 5; spread at iteration 30 is 0.44 against 0.35 (medians) |
| Two peaks: w = 1, let it fly | 1 | w, boundary | 11 outside at iteration 12, all 20 at the end, spread 2070; with walls the spread ends at 2.85, with a speed limit of 0.2 at 1.56, against 0.002 (medians) |
| Two peaks: w falling, c₁ = c₂ = 2 | 7 | w, its fall, c₁, c₂ | finds the narrow hill at iteration 68; 8 of 20; with the usual c the fall gives 5 of 20; the 8 end with spreads of 2.11 or more |
| Himmelblau: cognitive only | 1 | c₂ = 0 | 3 of 20 personal bests end on a minimum, the middle one at f = 11.5; median 3 against 19.5 with the swarm |
| Himmelblau: the ring | 1 | topology | all four minima held at iteration 20 and at the end; median 3; the swarm holds one in 18 of 20 |
| Rastrigin: social only | 1 | c₁ = 0 | stops in the hollow at (0, −0.995), f = 0.995; 7 of 20 do |
| Rastrigin: the standard swarm | 1 | nothing | every seed gets within 0.01 of f = 0, by iteration 42 in the median |

The numbers are the mock's measurements, measured again on the app's engine, with one correction. The decision said the ring on Himmelblau holds "three at the end". That is the median over 20 seeds; seed 1 itself still holds all four, and the text says both.

Definitions, as in the mock's `measure.cjs`:
- the narrow hill is found when the best so far passes f = 0.9;
- a point is on a minimum within 0.1 of it;
- "in the middle of seeds 1 to 20" is the median.

Tests:
- 4 file tests:
  - eight presets, in order, with names that fit;
  - each changes only its lesson's settings (and its seed);
  - a bad file is named;
  - loading asks first, sets the configuration and seed, names the preset in the brand, and the name goes when a setting changes.
- 8 run tests: each asserts every number in its text against the engine, over seeds 1 to 20 where the text says so.
- 1 browser test: the drawer lists the eight; loading the ring asks first, names itself, and its run reaches the narrow hill by iteration 7, as the engine does.
- Mutations: 7 tried (seeds, settings, texts, the iteration limit, the radius of "on a minimum"), all caught.
