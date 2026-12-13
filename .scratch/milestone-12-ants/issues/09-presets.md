# 09 Presets with measured texts

Status: resolved
Type: task
Blocked by: 08
Spec: ../spec.md

## What to build

The eight presets of the spec, seeds chosen from measured runs, lesson and look-for texts whose numbers tests assert against the engine.

## Done when

- Each preset's texts agree with the engine's numbers.

## Comments

## Answer

Eight presets live as data files in `src/ui/aco/presets/` and load from the drawer's Presets section through the usual notice. Each changes only what its lesson is about (a test checks this). Every number in a text is measured on the app's engine by `presets.test.ts`, `presets-tour.test.ts` and `presets-grid.test.ts`.

| Preset | Seed | What the text says (measured) |
|---|---|---|
| burma14: all ants | 8 | Reaches 3,323 at iteration 14, λ ends at 4.50; 6 of seeds 1–20 find it, median 3,336 |
| burma14: best so far only | 1 | 3,461 from iteration 10, λ = 2; none of 20 finds 3,323; all settled by iteration 12 |
| burma14: best so far with MAX–MIN | 1 | τ0 = τmax of the nearest-neighbour tour; finds 3,323 at iteration 39; 7 of 20, against none without the bounds |
| burma14: pheromone only (β = 0) | 1 | 4,380; none of 20 beats the nearest-neighbour tour, 3,841; median 4,294; λ near 11 of 13 |
| burma14: distance only (α = 0) | 1 | 3,416 at iteration 15; median 3,465; λ ends at 9.86 |
| berlin52: all ants | 1 | 7,675 (1.8% over 7,542) at iteration 159; ranked with the same seed settles on 7,743 by iteration 15; medians over seeds 1–5 are 7,675 and 7,780 |
| Two peaks: ranked, the empty corners | 6 | At the end of iteration 13 the four corners lead and about half the next ants are expected on points with q under 0.05; 15 of 20 landed there; 4 of 20 seeds reach the best point |
| Rastrigin: all ants | 2 | Ends at q = 0.985 at (−1.02, 0) with λ = 20.5; 9 of 20 reach the centre, against 18 with iteration best |

The mock's MAX–MIN figure (7 of 20) held with τ0 at τmax. The mock had started the bounds from m / L_nn; started from there, the figure is also 7.

The browser tests (`aco-presets.spec.ts`) cover:
- the list;
- the brand line naming a long preset in full;
- best so far and MAX–MIN with the same seed;
- the four rings of the empty corners.
