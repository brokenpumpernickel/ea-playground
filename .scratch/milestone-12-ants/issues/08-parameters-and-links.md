# 08 Parameters and share links

Status: resolved
Type: task
Blocked by: 07
Spec: ../spec.md

## What to build

The drawer: example, map or function, grid size, ants, τ0 (with its default and the MAX–MIN default), seed (reset); α, β, ρ, Q, rule with n or e, bounds, iterations, stop at the optimum (from the next iteration, marked pending). Share links that carry all of it.

## Done when

- Changes apply when the spec says; a link reproduces the run; a damaged link says what is wrong.

## Comments

## Answer

**The drawer** has these sections:
- **Run setup** (needs a restart): the example, map (with cities and map seed where they apply) or function and values per variable, ants, τ0, and the seed.
  - τ0's help gives both defaults, m / L_nn and with the MAX–MIN bounds Q / (ρ · L_nn); on the grid they are 1 and Q / ρ. A button for each fills it in.
  - More ants move τ0 with them while it is still at its default.
  - Another map or function brings its own ants, τ0, e and iterations, keeping the rule. Another example brings all its settings and seed.
- **How an ant chooses:** α, and β on a map.
- **Pheromone update:** ρ, Q, the rule with its e or n, and the bounds.
- **Stopping:** the iterations and stop at the optimum.

Everything outside the run setup applies from the next iteration and is marked as pending.

**Share links** carry the setup, parameters and seed (`src/ui/aco/link.ts`). A damaged link names every problem at once, in the drawer's words.

Tests:
- 7 drawer-model tests, 4 link tests (including that a link reproduces a run), and 5 browser tests (the defaults, a waiting rule and n taking effect at iteration 3, a map change keeping the rule, switching example, and opening a link).
- 8 mutations, all caught.
