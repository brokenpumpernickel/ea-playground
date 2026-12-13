# 04 The landscape with the swarm

Status: resolved
Type: task
Blocked by: 03
Spec: ../spec.md

## What to build

The heatmap of the GA with the particles, velocity lines, personal bests joined to their particles, the best so far, the ring's lines to the bests followed, optional trails; arrowheads for particles outside the bounds; the function chosen above the picture.

## Done when

- Every mark is at the engine's place (view-model tests); the picture says in words what it shows.
- A particle flying out is drawn on the edge, pointing where it is.

## Comments

## Answer

`LandscapePanel.svelte` draws the swarm over the GA's own heatmap component (`Heatmap.svelte`, through its `overlay`), as annealing's walker does. So the colouring, isolines, axes and colour bar are the GA's. The view model is `landscape-model.ts`.

What is drawn:
- **Particles.** Each one with its velocity line (to where it would go next at that speed), its personal best ○ joined to it, and the particle in focus in blue.
- **The ring.** An orange dashed line from each particle to the personal best it follows, unless that is its own.
- **Trails**, off by default: each particle's places at the end of up to five iterations before, then now.
- **Outside the bounds.** An orange arrowhead with its tip at the nearest place on the frame, pointing at the particle. Its distance is written beside it when it is the particle in focus or when three or fewer are outside. The key counts them ("▶ 10 outside the bounds, not evaluated").
- **The function list** above the picture asks before restarting, and keeps the parameters.
- **A sentence** stands for the picture.

One change from the mock, for consistency across the app: the optima are marked ✕ with "optimum", as on the GA's heatmap, and the best so far is a ★, as for annealing's walker. The mock had rings for the optima and a × for the best.

Also, the number of particles is in the brand line ("Two peaks · 20 particles · swarm · walls absorb") rather than a chip, which did not fit beside the name.

Tests:
- 7 view-model tests: the edge arrow; every mark at the engine's place; the ring's lines; mid-iteration places and the focus; a particle flying out; trails at the start of a run and later; f for a minimised function.
- 4 browser tests: marks against the engine at iteration 3; the ring's lines against `followsOf` and trails; flying out against the engine; the function list.
- Mutations: 7 tried, 7 caught. One was caught only after moving the minimised test's best off the optimum, where f = 0 = −f.
- Screenshots at 1920 × 1080, looked at: the start, mid-move, Himmelblau on the ring with trails, and w = 1 flying out with 10 outside. The key fits in all of them.
