# Milestone 12: ant colony optimisation

Status: specified from the grill (two rounds, both "Yes to all, go ahead") and the reviewed mock (all eleven decisions, "Yes to all, go ahead").

Vocabulary follows `CONTEXT.md`. New terms for the glossary when built: **ant**, **pheromone**, **evaporation**, **deposit**, **update rule**, **iteration** (of a colony), **MAX–MIN bounds**, **λ-branching factor**, **grid of values**.

## Problem

The instructor wants ant colony optimisation with examples: the TSP and a function optimisation, with the pheromone matrix visualised and a choice of how the pheromone is updated (best, n best, all and so on). `CLAUDE.md` had deferred ant colony optimisation; this milestone lifts that.

## Goal

A fourth entry in the problem menu, *Ant colony optimisation*, with two examples: a tour on the app's maps and a function on a grid of values. Every choice an ant makes can be followed, and the pheromone that guided it can be seen growing, fading and settling.

## Decisions

- **A fourth algorithm.** Its own DOM-free engine (`src/engine/aco/`), session and screen (ADR 0008). A new ADR records how an iteration maps onto the run layer.
- **Examples.** TSP on the app's maps, burma14 by default (14 × 14 matrix, 14 ants), up to berlin52. A function on a **grid of values**: x and y each take one of N evenly spaced values including both bounds (N = 41 by default, 8 to 64; with 41 each function's best point is a grid point), on two peaks (default), Rastrigin and Himmelblau; minimised functions show fitness = −f, and higher is always better.
- **How an ant chooses.** The random-proportional rule of Ant System only: p(j) ∝ τ^α · η^β over the cities not yet visited, η = 1 / distance. On the grid there is no η: p ∝ τ^α, x first, then y. Ant Colony System (q0, local update) is out of scope.
- **Update rules.** Evaporation τ ← (1 − ρ)·τ first, then a deposit by one of: **All ants** (Ant System: each ant Q / L on its edges); **Elitist** (all ants, plus e × Q / L of the best tour so far); **n best, ranked** (the n best ants of the iteration with weights n, n − 1, …, 1, and the best so far with weight n + 1); **Iteration best**; **Best so far**. Deposits are symmetric.
- **Grid deposit.** Q × q, where q = (fitness − lowest) / (highest − lowest) over all N² grid points (known exactly), shown as "q = 0.83 of the way from the worst grid point to the best". The same q ranks the ants and sets the bounds.
- **MAX–MIN bounds.** A switch independent of the rule, off by default: τmax = Q / (ρ · L_best) (grid: Q · q_best / ρ), τmin = τmax / (2n) (grid: / (2N)), recomputed when the best improves, shown on screen; values held at a bound are marked. With the bounds on, τ0 defaults to τmax of the nearest-neighbour tour, 1 / (ρ · L_nn) (grid: Q / ρ). The λ-branching chart says, with the bounds on, that λ falls to 2 under them too: what they keep is a chance for every road.
- **Where ants start (TSP).** Ant k at city k, wrapping round; no draw.
- **Steps.** One press shows a whole choice (candidates, probabilities, draw, outcome). Cycle = **iteration**; stages = ant 1 … ant m, evaporate, deposit; micro-steps = one choice of one ant (next city; value of x or of y), one deposit, and the clamp to the bounds. Step shows one choice, the second button finishes the ant, the third the iteration.
- **Views.** TSP: pheromone on the map (edge thickness and darkness ∝ τ, the current ant's partial tour on top); the n × n matrix ordered along the best tour so far, linked to the map both ways; the current choice (candidates with τ, η, τ^α·η^β, p, the draw u, the city chosen). Colours are relative to the largest value the iteration reaches (at its start or after its deposits), so evaporation fades the picture and a deposit brightens it; the key says what the darkest is. The matrix's order is the best tour so far at the start of the iteration (the nearest-neighbour tour before there is one), from city 1. Grid: the landscape heatmap at the grid's resolution with this iteration's ants; pheromone as bars along the x and y axes and as a 2 × N matrix; an optional overlay of p(x) · p(y); no 3-D surface.
- **Evaporate and deposit.** Evaporation is one step showing every value × (1 − ρ), before and after. Deposit is one step per depositing ant, in rank order where ranks matter, with its tour or point, weight and amount; with the bounds on, a last step shows the values clamped. The slowest playback tier animates an ant walking its edge.
- **Defaults.** TSP (Dorigo and Stützle 2004, Ant System): m = number of cities, α = 1, β = 2, ρ = 0.5, Q = 1, τ0 = m / L_nn (the nearest-neighbour tour's length, shown and editable), rule All ants, bounds off, e = number of cities, n = 6; burma14 runs 100 iterations. Grid: 20 ants, α = 1, ρ = 0.1, Q = 1, τ0 = 1, rule All ants, bounds off, 50 iterations.
- **Stopping.** The iteration limit, or optionally reaching the known optimum (TSPLIB's or the computed one, exact; on the grid within ε, a thousandth of the fitness range, of the best grid point, so that each of Himmelblau's four minima counts). The length chart draws the nearest-neighbour length and the optimum as labelled lines.
- **When changes apply.** α, β, ρ, Q, the rule with its n or e, and the bounds switch: from the next iteration. Map, function, grid size, number of ants, τ0 and seed: reset.
- **Over time.** Tour length (or f): best so far, iteration best, iteration mean. How settled the pheromone is: the λ-branching factor (λ = 0.05; per variable on the grid). Small pictures of the pheromone at chosen iterations.
- **Presets** with measured, asserted texts (some fail, and say so): burma14 All ants; best so far only; best so far with MAX–MIN; β = 0; α = 0; berlin52 All ants (the text compares ranked); grid two peaks, ranked, the mixed corners; grid Rastrigin All ants (pheromone left spread).
- **Share links** carry the whole setup, parameters and seed, as for the other algorithms.

## Out of scope

Ant Colony System; ACO_R and other continuous ant algorithms; knapsack or other subset problems for ants; local search (2-opt) after construction; comparing two colonies side by side; a 3-D surface for the grid.

## Acceptance criteria

1. For a given configuration and seed a run is reproducible, and scrubbing back shows exactly what was shown.
2. Each choice shows the candidates, their weights and probabilities, the draw and the choice; the probabilities are the rule's.
3. Evaporation and every deposit change exactly the values shown, by the amounts shown; the matrix, the map (or bars) and the numbers agree.
4. Each update rule deposits what it is defined to; the bounds hold when on.
5. The λ-branching factor and the charts agree with the engine's numbers.
6. A share link reproduces the run.
7. Preset texts agree with the engine's numbers.
8. The screen works at 1920×1080 and 1366×768, in both themes and in projector mode, with a keyboard, and with reduced motion.

## Tickets

01 mock · 02 engine: the colony · 03 run layer, session and shell for a fourth algorithm · 04 the tour: map and matrix · 05 this step: choice, evaporation, deposit, clamp · 06 the grid · 07 the run over time · 08 parameters and share links · 09 presets · 10 review · 11 instructor's step-through.

## As built (recorded at the end of the milestone)

- **Layout.** Three panels across (the map or grid, the pheromone, this step) over the run over time; the example and the map or function are chosen above the picture, the rest in the drawer.
- **Evaporation is one step.** Entering the stage shows it; the deposits are one step each, and the clamp, with the bounds on, one more.
- **Another map or function keeps the rule** and brings its own ants, τ0, e and iterations; another example brings all its settings and seed.
- **τ0 in the drawer** shows both defaults and has a button for each; more ants move it with them while it is at its default.
- **The grid's rings** show p(x) · p(y) for the points at least 5% as likely as the likeliest; a ring's area is that share.
- **The λ chart** says what its floor means (2 on a map, 1 on a grid) and, with the bounds on, adds that they keep a chance on every road.
- **Measured** (the presets' texts, asserted): burma14 finds the optimum in 6 of seeds 1–20 with all ants, never with best so far only, in 7 with best so far and MAX–MIN; pheromone only never beats the nearest-neighbour tour; on two peaks ranked reaches the best point in 4 of 20; on Rastrigin all ants reaches the centre in 9, iteration best in 18.
- **Differences from the shell the GA uses.** No keys E (focus view) or F (function). With a preset loaded its name replaces the line under the title. The status beside the seed is shortened with "…" when the stop criterion does not fit ("Paused · stop criterion: …"); pointing at it shows it whole, as for the other algorithms.
- **Not checked.** Pointing at roads and cells by touch on real hardware.
- **Evidence.** Criterion 1 by `colony.test.ts`, `session.test.ts` and `aco-scrub.spec.ts`; 2 by `step-model.test.ts` and `aco-step.spec.ts`; 3 by `colony.test.ts`, `tour-model.test.ts`, `grid-model.test.ts`, `aco-tour.spec.ts` and `aco-grid.spec.ts`; 4 by `colony.test.ts`; 5 by `time-model.test.ts` and `aco-time.spec.ts`; 6 by `link.test.ts`, `aco-drawer.spec.ts` and `published.spec.ts`; 7 by `presets*.test.ts`; 8 by `aco-geometry.spec.ts`, `aco-a11y.spec.ts`, `classroom-m12.spec.ts` (with `screenshots/`) and the instructor's step-through.
