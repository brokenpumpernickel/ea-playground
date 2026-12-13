# Milestone 13: particle swarm optimisation

Status: specified from the grill (two rounds, both "Yes to all, go ahead") and the reviewed mock (all nine decisions of `mock/README.md`, "Yes"; four of them changed by the measurements: 4 the stop within ε, off by default; 5 the colouring, linear as the GA's; 8 the presets; 9 the first move).

Vocabulary follows `CONTEXT.md`, whose particle swarm section was written in the grill: **particle**, **velocity**, **personal best**, **neighbourhood best** (the **swarm best** on the swarm topology), **inertia**, **cognitive pull** and **social pull**, **iteration**, **boundary rule**.

## Problem

The instructor wants particle swarm optimisation as one more example, so that students can follow a swarm on the landscapes they already know from the GA and the colony.

## Goal

A fifth entry in the problem menu, *Particle swarm optimisation*, on the four landscape functions. Every particle's move can be followed as the sum of its inertia, its cognitive pull and its social pull, with the random numbers that scaled them, and the swarm's spreading, settling or exploding can be seen over time.

## Decisions

- **A fifth algorithm.** Its own DOM-free engine (`src/engine/pso/`), session and screen (ADR 0008). A new ADR records how an iteration maps onto the run layer.
- **The example.** One: the four landscape functions of the GA (Single peak, Two peaks, Rastrigin, Himmelblau) with their bounds, direction and optima; minimised functions have fitness = −f, and higher fitness is always better. The function is chosen above the picture. No higher-dimensional version and no 3-D surface (possible later).
- **The update.** v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x), x ← x + v, with fresh r₁, r₂ in [0, 1) for each particle, iteration and dimension (drawn r₁x, r₁y, r₂x, r₂y). The inertia w is constant or falls linearly from w to w_end over the iterations (Shi and Eberhart). The defaults are Clerc's constriction values, w = 0.7298 and c₁ = c₂ = 1.49618, and the drawer says they are the constriction factor written as an inertia weight.
- **Topology.** Swarm (gbest: everyone follows the swarm best) or ring (lbest: each particle follows the best of itself and its two neighbours by number). On the ring the picture draws each particle's line to the personal best it follows.
- **Synchronous.** Every particle moves from the bests as they stood at the start of the iteration; the bests are shared once, at the end.
- **Boundary rule.** Absorb (default: stop at the wall, that part of v becomes 0), reflect (bounce back off the wall, that part of v reverses; an overshoot of more than the range stops at the far wall), or let it fly (it goes on, is not evaluated outside and cannot make its personal best there). An optional speed limit vmax, a share of the range per dimension, off by default. Every wall and limit that acts is said in the step panel.
- **Ties.** A personal best moves only to a strictly better place; tied personal bests go to the lowest-numbered particle.
- **Steps.** Cycle = **iteration**; stages **move** (one micro-step per particle: r₁, r₂, the three parts, the new v, the new x, any wall or limit), **evaluate** (one per particle: the fitness, the personal best kept or replaced), **share** (one: the neighbourhood bests and the best so far). Keys as for the other algorithms: → a micro-step, ⇧→ to the end of the stage, G the iteration, ← back.
- **Views.** The landscape heatmap of the GA (fitness coloured linearly, optima ringed) with the particles, velocity lines, personal bests joined to their particles, the best so far, optional trails of the last five places; outside the bounds an arrowhead on the frame's edge. The middle panel: the particle in focus, zoomed to its x, p, g and new x with a scale bar, the parts drawn head to tail and labelled with their lengths, dashed lines all the way to p and to g; while evaluated, the old and new place and the personal best; at the start and in the share, who follows whose personal best, round a circle. The step panel with the numbers.
- **Defaults.** 20 particles (2 to 60), positions uniform within the bounds, velocities uniform in ±range/4 (or zero), w = 0.7298 constant (w_end 0.4 when falling), c₁ = c₂ = 1.49618, swarm, absorb, no speed limit, 100 iterations.
- **Stopping.** The iteration limit, or optionally within ε of the optimum (the GA's ε, a thousandth of the fitness range), off by default: with it on, the defaults stop Himmelblau and Single peak by iteration 7.
- **When changes apply.** w, w_end and the fall, c₁, c₂, the topology, the boundary rule and vmax: from the next iteration. Function, number of particles, starting velocities and seed: reset.
- **Over time.** f: best so far, mean now, mean personal best, with the optimum drawn. Distance: the spread (mean distance to the swarm's centre) and the mean speed. Pictures of iterations 1, 5, 10, 25 and the last.
- **Presets** with measured, asserted texts (some fail, and say so): the eight of `mock/README.md`, decision 8, as decided.
- **Share links** carry the whole setup, parameters and seed, as for the other algorithms.

## Out of scope

Constriction as a separate mode; von Neumann and random topologies; asynchronous updates; bare-bones, fully informed and other PSO variants; more than two dimensions; a 3-D surface; comparing two swarms side by side.

## Acceptance criteria

1. For a given configuration and seed a run is reproducible, and scrubbing back shows exactly what was shown.
2. Each move shows r₁, r₂, the three parts, the new velocity and the new place, and they are the engine's; the parts add up to the velocity.
3. Each evaluation keeps or replaces the personal best by the rule; the share gives each particle the best of its neighbourhood.
4. The boundary rules and the speed limit act as defined, and each time they act it is said.
5. The charts and pictures agree with the engine's numbers.
6. A share link reproduces the run.
7. Preset texts agree with the engine's numbers.
8. The screen works at 1920×1080 and 1366×768, in both themes and in projector mode, with a keyboard, and with reduced motion.

## Tickets

01 mock · 02 engine: the swarm · 03 run layer, session and shell for a fifth algorithm · 04 the landscape with the swarm · 05 the particle in focus and who follows whom · 06 this step: move, evaluate, share · 07 the run over time · 08 parameters and share links · 09 presets · 10 review · 11 instructor's step-through.
