# 02 Ant colony engine: the colony on a map and on a grid

Status: resolved
Type: task
Blocked by: 01
Spec: ../spec.md

## What to build

DOM-free `src/engine/aco/`: the TSP colony (ants from city k, the random-proportional rule) and the grid colony (x then y, p ∝ τ^α, q from the grid's lowest and highest fitness); evaporation; the five update rules; the MAX–MIN bounds; the λ-branching factor; reaching the optimum; the run-layer `Algorithm` (an iteration a cycle; stages ant 1 … ant m, evaporate, deposit; micro-steps one choice, one deposit, the clamp); replaying an iteration to any micro-step; defaults, validation in words, warnings and setup differences.

## Done when

- Hand-worked choice probabilities, deposits under each rule, evaporation and the bounds on a small map and a small grid.
- The draw is made only when there is more than one candidate; the same seed gives the same run; events regenerated from a snapshot are the same.
- Replaying an iteration's events ends in the iteration's final pheromone; λ hand-worked.

## Comments

## Answer

`src/engine/aco/colony.ts`, exported from the engine.

- **Setup** (reset): `{ problem: 'tsp', map, ants, tau0 }` or `{ problem: 'grid', function, values, ants, tau0 }`. **Params** (next iteration): α, β, ρ, Q, rule (`all`, `elitist`, `ranked`, `iteration-best`, `best-so-far`), e, n, bounds, stop `{ generationLimit, atOptimum }`.
- **Cycle** = iteration. Stages `a1 … am` (micro-step k = the ant's k-th choice; a map's last choice has `u: null`), `evaporate` (one micro-step), `deposit` (one micro-step per deposit, then the clamp when the bounds are on).
- `choiceAt` gives the candidates, τ, η, weights and shares an ant faces. If every candidate weighs 0 (the pheromone ran out, for example best so far with ρ = 1), they are equally likely; `even` says so, for the view to explain.
- `planDeposits`, `boundsFor`, `clamp`, `lambdaBranching` and `replayIteration` (any point of an iteration; it ends in the same pheromone as the snapshot because both apply the events with the same function).
- The best so far is updated before the deposit. Ranking and "better" treat values within a billionth as equal (a tour read from another city differs in its last bits), and ties go to the lower ant number.
- Reached: a tour within a billionth of the optimum; a grid point with q ≥ 0.999.
- Defaults: map m = n, τ0 = m / L_nn, α 1, β 2, ρ 0.5, Q 1, e = n, n = 6, 100 iterations (200 above 30 cities); grid 41 values, 20 ants, τ0 1, ρ 0.1, e 5, 50 iterations. `defaultTau0` gives τmax of the NN tour (grid Q / ρ) with the bounds on.
- A temporary test (not kept, since it read the mock) ran the engine and the mock side by side: 5 configurations × 3 seeds × 30 iterations, with identical ant paths, best values, pheromone (to 12 digits) and λ. The mock's measurements in `../mock/README.md` hold for the app.
- 31 unit tests. Mutations: 10 tried, 10 caught (two caught only after adding the iteration-1 best-so-far test and a λ row between 5% and 10%).
