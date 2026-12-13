# Milestone 13 mock: particle swarm optimisation (throwaway)

Open `index.html` in a browser. It is clickable: step with the buttons or the keys (← → ⇧→ G Space); click a chart or a picture under "Over time" to jump; the preset list loads the candidate presets. The toolbar's fields stand in for the parameter drawer and restart the run. `pso.js` is a small seeded swarm written for the mock (mulberry32, as the app; the four landscape functions as `src/engine/landscape.ts`), so every number is from a real run, but nothing here is app code. `measure.cjs` made the numbers below (`node measure.cjs`, from this folder); `shots.mjs` and `smoke.mjs` run from the repository root. `smoke.mjs` checks, over five setups: the same seed gives the same run; g is the neighbourhood best as it stood at the start of the iteration (synchronous); the three parts add up to the new velocity and x + v to the new place; r₁ and r₂ lie in [0, 1); the speed limit and the walls hold; a personal best never gets worse; a particle outside is not evaluated; each neighbourhood best is the best of its neighbourhood; and, on the screen, stepping back 100 frames retraces exactly what stepping forward showed (swarm and ring). All pass, no page errors.

## Screenshots (1920×1080 unless named)

| File | What it shows |
|---|---|
| `01-start` | Iteration 0: the swarm placed; the middle panel shows who follows whom |
| `02-move-first` | Particle 1's first move: p = x, so no cognitive pull; it hits the wall y = −5 and is absorbed |
| `03-move-iteration-4` | A move drawn head to tail: w·v, then the social pull; the dashed line goes all the way to g |
| `04-evaluate-better` | An evaluation that replaces the personal best |
| `05-share` | The share: everyone now follows particle 11's personal best, a new best so far |
| `06-iteration-12-trails` | Trails of the last five places |
| `07-standard-swarm-end-broad-hill` | Preset 1 at the end: settled on the broad hill |
| `08-ring-share`, `09-ring-end-narrow-hill` | Preset 2: the ring's share (who follows whom changes locally); the narrow hill found |
| `10-w1-let-fly-iteration-12` | Preset 3: 11 particles outside, drawn as arrowheads on the frame's edge |
| `11-w1-absorbed`, `12-w1-speed-limit` | The same with walls that absorb, and with vmax = 0.2 of the range: each event said in the step panel |
| `13-falling-inertia-end` | Preset 4 at the end |
| `14`–`17` | Presets 5–8 |
| `18-dark`, `19-1366x768` | The dark theme; the smaller laptop screen |

## What the mock settings reach (seeds 1 to 20, 100 iterations, no stop within ε)

Defaults: 20 particles, w = 0.7298, c₁ = c₂ = 1.49618, swarm topology, walls absorb, no speed limit, velocities uniform in ±range/4. "Reached" = within ε (a thousandth of the fitness range) of the optimum.

| Setup | Result |
|---|---|
| Two peaks, swarm | narrow hill (the optimum) in 5 of 20; the rest settle on the broad hill (median spread at the end 0.002) |
| Two peaks, ring | narrow hill in 9 of 20 |
| Two peaks, w = 1, absorb | 2 of 20; the swarm never settles (median 508 wall hits, spread 2.9 at the end) |
| Two peaks, w = 1, let it fly | 13 of 20 particles outside by iteration 20 (median); spread 7,411 by iteration 100 |
| Two peaks, w = 1, vmax = 0.2 | 7 of 20; spread 1.6 at the end |
| Two peaks, w falling 0.9 → 0.4, c = 1.49618 | 5 of 20: no gain; median spread 0.90 at iteration 30 against 0.35 |
| Two peaks, w falling 0.9 → 0.4, c = 2 (Shi and Eberhart) | 8 of 20; median spread 1.8 at iteration 30 against 0.35; runs that find the narrow hill stay spread (> 2) to the end, pulled back by personal bests left on the broad hill |
| Himmelblau, swarm | all 20 reach a minimum; the personal bests end on 1 minimum in 18 of 20 seeds |
| Himmelblau, ring | all 20; personal bests on 3 minima from iteration 20 to the end (median) |
| Himmelblau, cognitive only (c₂ = 0) | median 3 of 20 particles with a personal best on a minimum (19.5 with the swarm); median personal best f = 13.9 |
| Rastrigin, swarm | all 20 reach the centre (median iteration 31.5) |
| Rastrigin, ring | 19 of 20 (median iteration 40) |
| Rastrigin, social only (c₁ = 0) | 13 of 20; the other 7 stop in the hollow next to the centre, f = 0.995 |

## Decisions to review (recommendations first; the mock shows each)

1. **Layout.** The landscape with the swarm (left); the middle panel shows the particle in focus (its new velocity while moving, old and new place while evaluated) or, at the start and in the share, who follows whose personal best; this step's numbers (right); the run over time below. Recommended.
2. **One press, one particle.** Step shows a particle's whole move (r₁, r₂, the three parts, new v, new x, any wall or limit) or its whole evaluation; the share is one press. With 20 particles an iteration is 41 presses; Stage (⇧→) and Iteration (G) skip. Recommended.
3. **The diagram is zoomed to the particle,** framing x, p, g and the new x, with a scale bar, so a small move is as readable as a large one. Its lengths are labelled. Recommended.
4. **Stop within ε: off by default** (changed from the grill). With it on, the defaults stop Himmelblau at iteration 5.5 and Single peak at 6.5 (medians), before the swarm has settled or the ring has held its minima; the presets need it off. It stays in the drawer with the GA's ε. Recommended.
5. **The heatmap colours fitness linearly, as the GA's,** so the same function looks the same in both. On Himmelblau that makes the middle mostly yellow; the four minima are marked with rings. A log scale for the swarm only would show Himmelblau's valleys better but break the match. Recommended: linear.
6. **Over time: two charts on one axis each.** f (best so far, mean now, mean personal best) with the optimum drawn; and distance: the spread (mean distance to the swarm's centre) and the mean speed, which share a unit. Pictures of iterations 1, 5, 10, 25 and the last. Recommended.
7. **Outside the bounds** ("let it fly"): an arrowhead on the frame's edge pointing where the particle is, labelled "… out" for the particle in focus or when three or fewer are out; the key counts them; the step panel gives the real place. Recommended.
8. **The presets, changed by the measurements** (texts to be measured again on the app's engine):
   1. *Two peaks: the standard swarm* (seed 1): settles on the broad hill; 5 of 20 find the narrow one.
   2. *Two peaks: the ring* (seed 3; replaces "Rastrigin: swarm against ring", which teaches nothing: 20 against 19): the ring finds the narrow hill at iteration 7; 9 of 20 against the swarm's 5.
   3. *Two peaks: w = 1, let it fly* (seed 1; was "w = 1, no speed limit" with walls that absorb): the swarm explodes; the text gives the absorb and vmax numbers.
   4. *Two peaks: inertia falling 0.9 → 0.4, c₁ = c₂ = 2* (seed 7, Shi and Eberhart's setting): finds the narrow hill at iteration 68; 8 of 20; the text says that with the default c the fall gains nothing (5 of 20), and why found runs stay spread.
   5. *Himmelblau: cognitive only* (seed 1; the lesson changes): not lone climbers spread over four minima, but lone searchers that stall: 3 of 20 particles end on a minimum, against 19.5 with the swarm.
   6. *Himmelblau: the ring* (seed 1): holds all four minima at iteration 20 and three at the end; the swarm holds one in 18 of 20 seeds (the lesson changes: no single minimum "wins").
   7. *Rastrigin: social only* (seed 1): stops in the hollow at (0, −0.995), f = 0.995; 7 of 20 do.
   8. *Rastrigin: the standard swarm* (seed 1; new, the baseline for 7): every seed reaches the centre.
   Recommended.
9. **Velocities start uniform in ±range/4,** as agreed; "zero" is the other choice in the drawer. The first move of a particle has no cognitive pull (p = x), which the step panel says. Recommended.
