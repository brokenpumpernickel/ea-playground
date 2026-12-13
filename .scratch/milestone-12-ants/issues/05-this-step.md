# 05 This step: a choice, evaporation, a deposit, the clamp

Status: resolved
Type: task
Blocked by: 04
Spec: ../spec.md

## What to build

The step panel: the choice (formula, candidates with τ, η, τ^α·η^β and p, the strip of shares with u, the outcome; a last city without a draw); evaporation (largest and total before and after); a deposit (the rule in words, the list of deposits, the amount); the clamp (τmax, τmin, how many moved); the start of an iteration.

## Done when

- Every number shown is the engine's (view-model tests against hand-worked cases).
- Stepping through a whole iteration shows each kind (end-to-end).

## Comments

## Answer

The step panel shows one of five kinds:
- **The start.**
- **A choice:**
  - The formula with α and β, and the candidates' τ, η, τᵅ·ηᵝ and p. It lists the 7 most likely plus the chosen one, then "and k more, together p …".
  - A strip of the shares in candidate order, with u on it.
  - The outcome. Its decimals widen until the share's two ends differ, so a 0.0006 share still reads truthfully.
  - A last city gets "Only city X is left" instead of a draw, and the tour's end gives its length.
- **Evaporation:** the largest value and the total, before and after.
- **A deposit:** the rule in words with this run's n or e, every deposit with its weight and amount (done, now, later), and the sum.
- **The clamp:** τmax and τmin with how they are worked out, and how many values moved.

On the grid the same panel speaks of values, with no η, and says where the ant landed.

Tests:
- 15 model tests against hand-worked cases.
- Browser tests step through a choice, a deposit and the clamp.
- Mutations: 6 tried, 4 caught at first. A 5th was caught after adding the test for a choice outside the seven. The 6th was equivalent (the clamp is the last micro-step), so its condition was removed.
