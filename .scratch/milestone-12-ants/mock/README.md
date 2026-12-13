# Milestone 12 mock: ant colony optimisation (throwaway)

Open `index.html` in a browser. It is clickable: choose the example at the top left; step with the buttons or the keys (← → ⇧→ G Space); click the chart, the λ chart or a picture under "Over time" to jump; point at a road on the map or a cell of the matrix to light both. The toolbar's fields stand in for the parameter drawer and restart the run. `aco.js` is a small seeded ant colony written for the mock (mulberry32, as the app), so every number is from a real run, but nothing here is app code. `measure.cjs` and `corners.cjs` made the numbers below (`node measure.cjs`, from this folder); `shots.mjs` and `smoke.mjs` run from the repository root. `smoke.mjs` checks that stepping back retraces the screens across iterations, that evaporation and the deposits add up to the next iteration's pheromone exactly, that the choice probabilities sum to 1, and that MAX–MIN keeps every value between its bounds; all pass, no page errors.

## Screenshots (1920×1080 unless named)

| File | What it shows |
|---|---|
| `01-tsp-start` | burma14, iteration 1: every road has the same pheromone |
| `02-tsp-choice` | One choice: the candidates with τ, η, τ^α·η^β and p, the draw u on a strip of shares |
| `03-tsp-ant-finished` | Two ants' tours built; the third under way |
| `04-tsp-evaporation` | Every value halves (ρ = 0.5): largest and total before and after |
| `05-tsp-deposit` | An ant's deposit, its roads outlined in the matrix |
| `06-tsp-iteration-11-pointing` | Pointing at a cell lights its road on the map |
| `07-tsp-end` | All ants after 100 iterations: the optimum 3,323 found, pheromone still spread |
| `08-tsp-best-so-far-settles` | Best so far only: one tour left (λ = 2), a worse one |
| `09`, `10` | Best so far with MAX–MIN: the clamp step, and evaporation under the bounds |
| `11-berlin52-ranked` | berlin52, n best ranked: the band beside the diagonal |
| `12-grid-choice`, `13-grid-deposit` | Two peaks on a 41 × 41 grid: choosing x; a deposit on x's cell and y's cell |
| `14-grid-two-peaks-mixed-corners` | Ranked, seed 6, iteration 13: the rings (p(x)·p(y)) sit on four corners, two of them empty land |
| `15-grid-two-peaks-end`, `16-grid-rastrigin-iteration-best` | Ends of runs |
| `17-dark`, `18-1366x768` | The dark theme; the smaller laptop screen |

## What the mock settings reach

**burma14** (optimum 3,323; best nearest-neighbour tour 3,841; 14 ants, α = 1, β = 2, ρ = 0.5, 100 iterations; seeds 1 to 20):

| Update | Optimum found | Median best | λ at the end (median) |
|---|---|---|---|
| All ants | 6 | 3,336 | 5.6 |
| All ants + MAX–MIN | 2 | 3,394 | 10.1 |
| Elitist (e = 14) | 6 | 3,336 | 2.3 |
| n best, ranked (n = 6) | 2 | 3,381 | 2.0 |
| n best, ranked + MAX–MIN | 4 | 3,346 | 7.7 |
| Iteration best | 2 | 3,381 | 2.0 |
| Iteration best + MAX–MIN | 8 | 3,336 | 2.0 |
| Best so far | 0 | 3,381 | 2.0 |
| Best so far + MAX–MIN | 7 | 3,336 | 2.0 |
| All ants, β = 0 (pheromone only) | 0 | 4,317 | 10.9 |
| All ants, α = 0 (distance only) | 0 | 3,469 | 9.8 |

**berlin52** (optimum 7,542; nearest neighbour 8,181; 52 ants, 200 iterations; seeds 1 to 5): All ants median 7,675; ranked 7,780 (settled, λ = 2); best so far + MAX–MIN 7,848. None found the optimum.

**Grid of 41 × 41** (20 ants, α = 1, ρ = 0.1, 50 iterations; seeds 1 to 20; reached = within ε of the best grid point, see decision 7):

| Update | Two peaks | Rastrigin | Himmelblau |
|---|---|---|---|
| All ants | 1 | 9 | 17 |
| n best, ranked | 4 | 13 | 16 |
| n best, ranked + MAX–MIN | 5 | 20 | 20 |
| Iteration best | 13 | 18 | 20 |
| Best so far | 17 | 20 | 19 |
| Best so far + MAX–MIN | 19 | 19 | 20 |

On two peaks the greedy rules do best: the narrow hill is worth q = 1 against the broad hill's 0.6, so once one ant lands there its deposit dominates, while All ants keeps feeding the broad hill, where most ants are. The mixed corners (decision 10, preset 7) appear for a few iterations with the ranked and iteration-best rules: in seed 6, ranked, at iteration 13, almost half of the next ants are expected to land on (−2.25, 3) or (2.75, −2.25), where there is nothing.

## Decisions to review (recommendations first; the mock shows each)

1. **Layout.** The solution with its pheromone (left); the pheromone matrix (middle); this step: the choice, evaporation, a deposit or the clamp (right); the run over time with the λ-branching factor and pictures (bottom). Recommended.
2. **One press, one whole choice.** Step shows a choice complete: the candidates, their probabilities, the draw and where the ant goes. A second press per choice (probabilities, then the draw) would double the presses for 182 choices an iteration on burma14. The second button goes to the end of this ant's tour (or of the next stage), the third to the end of the iteration. Recommended.
3. **Where the ants start (TSP).** Ant k starts at city k (wrapping round when there are more ants than cities), so with one ant per city every city has one and no draw is needed. Ant System places ants at random cities; with m = n the difference is small and the fixed start is easier to follow. Recommended.
4. **Colour scale: the largest value of the iteration, not the current largest.** A change from the grill (Q7). Scaled to the current largest, evaporation would change no colour at all, since every value shrinks by the same share. Scaled to the largest value the iteration reaches (at its start or after its deposits), the picture fades at evaporation and brightens at each deposit, and the scale is fixed within an iteration; the key says what 1 is. Recommended.
5. **Order of the matrix.** Rows and columns follow the best tour so far at the start of the iteration (the nearest-neighbour tour before there is one), from city 1, so a colony that agrees shows a band beside the diagonal (and in the corners, the road home). The order can change between iterations. Recommended.
6. **Grid size 41, not 32.** A change from the grill (Q1). With 41 values on [−5, 5] (step 0.25) or [−5.12, 5.12] (step 0.256), each function's best point is a grid point: two peaks' hills at −2.5 and 3, Rastrigin's 0, one of Himmelblau's minima at (3, 2). With 32 none of them is. The range stays 8 to 64. Recommended.
7. **"Reached" on the grid means within ε.** The app's tolerance ε, a thousandth of the fitness range, as the GA's landscape uses. Three of Himmelblau's four minima lie between grid points; within ε the nearest grid point to each counts, which is what a student would expect. Recommended.
8. **MAX–MIN starts at τmax.** With the bounds on, the starting pheromone defaults to τmax of the nearest-neighbour tour, 1 / (ρ · L_nn) (grid: Q / ρ, the τmax of a point with q = 1), as the MAX–MIN Ant System does; the mock keeps τ0 = m / L_nn, and the first clamp lowers every road at once. The bounds help iteration best and best so far (8 and 7 of 20 against 2 and 0) and hurt All ants (2 against 6): the README's table is the evidence a preset can quote. Recommended.
9. **λ under MAX–MIN.** The λ-branching factor falls to 2 under the bounds too: it counts roads above τmin + 5 % of the range, and τmin is far below that. What the bounds keep is not λ but a chance for every road (τmin / τmax = 1 / 28 on burma14, before η). Keep λ as agreed, and say this under its chart when the bounds are on. Recommended.
10. **Presets, revised by the measurements.** 1 burma14 All ants (optimum in 6 of 20 seeds); 2 Best so far (settles, λ = 2, never the optimum in 20); 3 Best so far + MAX–MIN (7 of 20); 4 β = 0 (worse than nearest neighbour: median 4,317 against 3,841); 5 α = 0 (median 3,469, λ stays near 10: it never learns); 6 berlin52 **All ants** rather than ranked (All ants ends within 2 % of the optimum, ranked settles on worse tours; the text says both); 7 two peaks, ranked, seed 6: the mixed corners at iteration 13; 8 **Rastrigin All ants** rather than iteration best (iteration best reaches the centre in 18 of 20, so it shows no failure; All ants reaches it in 9, its pheromone left spread over many hollows, λ ≈ 16). Seeds and texts are measured when the presets are built. Recommended.
11. **Iteration 1 on the map.** Every road starts equal, so the first picture is a full web of equal lines (`01`); it thins from the first deposit. Leave it: it is the honest start. Recommended.

## Known limits of the mock

- The toolbar restarts the run on every change; the app applies α, β, ρ, the rule and the bounds from the next iteration.
- No share links, presets, stop criterion, projector mode, accessibility work or animation of an ant walking.
- The grid's 3-D surface is left out by decision; the heatmap is drawn at the grid's resolution.
- The pictures over time are at fixed iterations (1, 5, 10, 25, last).
