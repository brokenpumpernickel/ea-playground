# 08 Parameters and share links

Status: resolved
Type: task
Blocked by: 07
Spec: ../spec.md

## What to build

The drawer: the setup (function, particles, starting velocities, seed; reset) and the parameters (w and its fall, c₁, c₂ with the constriction note, topology, boundary rule, vmax, stopping; next iteration), with help and pending tags; share links.

## Done when

- Changes apply when stated and are shown pending until then; invalid values are refused in words.
- A share link reproduces the run (unit and end-to-end).

## Comments

## Answer

`PsoDrawer.svelte`, with the form model `drawer-model.ts`. It is wired into `App.svelte`.

- **Run setup** (needs a restart): function, particles, starting velocities (random or zero) and seed, with "Apply and restart" naming what changed.
  - Another function brings its own ε. Its parameters then wait for its restart ("for the new function, from its restart"), as the colony's drawer does for another map.
  - Going back to the running function brings the run's ε back.
- **The new velocity** (from the next iteration):
  - The formula, and the note that the defaults are Clerc's constriction factor written as an inertia weight.
  - w; w falls (a switch, then w at the end); c₁; c₂.
  - The speed limit: a switch and a share of the range, with its size in the function's units ("vmax = 2 in each of x and y"). Its share is kept while it is off.
- **Whom a particle follows, and the walls**: topology and boundary rule, with help that changes with the choice.
- **Stopping**: iterations, and "within ε of the optimum" (a switch and ε).
- Every parameter shows "pending · before → after" until the next iteration.
- The engine's warning (w ≥ 1 with no speed limit) appears and goes away as the settings change.
- A field that is switched off (w at the end, the speed limit, ε) is kept as typed and not checked.
- Share links were already decoded in ticket 03. The drawer's Share section copies one.

Tests:
- 16 form-model tests:
  - reading a run back unchanged;
  - the speed limit on and off, in the function's units;
  - ε on and off;
  - eight invalid values, each refused in words (empty is not 0);
  - which errors wait for a restart;
  - the restart's changes by name;
  - another function's ε, and back.
- 4 browser tests:
  - the run's settings, a refused particle count, and a restart with 30 particles;
  - w changed in iteration 2 and shown pending, applying from iteration 3 (the step panel's formula reads w = 0.7298, then 1.2), with the warning coming and going;
  - another function's parameters waiting for its restart;
  - a share link (Himmelblau, ring, reflect, speed limit, seed 9) reproducing the engine's best after 3 iterations, with the drawer showing its settings.
- 2 published-site entries, checked here against the local build.
- Mutations: 10 tried, all caught.
- Screenshots looked at: the drawer, top and bottom. Changed after looking: the fall of w uses a switch like the others, and the bounds use a minus sign.
