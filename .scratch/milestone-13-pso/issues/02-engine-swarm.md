# 02 Particle swarm engine

Status: resolved
Type: task
Blocked by: 01
Spec: ../spec.md

## What to build

DOM-free `src/engine/pso/`: placing the swarm; the move (r₁, r₂ per dimension, the three parts, the speed limit, the boundary rules); the evaluation and the personal bests; the share (swarm and ring, ties to the lowest-numbered); the inertia's fall; within ε; the spread and mean speed; the run-layer `Algorithm` (an iteration a cycle; stages move, evaluate, share; micro-steps one particle, or the share); replaying an iteration to any micro-step; defaults, validation in words and setup differences.

## Done when

- Hand-worked moves (each part, a wall absorbed, a reflection, a reflection past the far wall, the speed limit, a particle flying out) and shares on a small swarm and on the ring.
- The same seed gives the same run; events regenerated from a snapshot are the same; replaying an iteration's events ends in its final swarm.
- The measurements of the mock are reproduced on the engine.

## Comments

## Answer

`src/engine/pso/swarm.ts` (exported from `src/engine`), with ADR 0011 for the steps.

- **Steps.** An iteration is a cycle with stages move (a micro-step per particle), evaluate (a micro-step per particle) and share (one act, seen on entering the stage). The update is synchronous: every move reads the bests as they stood at the start of the iteration.
- **Who follows whom** is not stored in the state. It is `followsOf(personal bests, topology)`, worked out at the start of each iteration with the topology then in force, so a topology changed at a boundary applies from the next iteration's first move. The share event carries the followers the moves used (`before`) and those the next iteration will use (`follows`). The swarm takes the best personal best; the ring takes the best of a particle and its two neighbours by number, wrapping round; a tie goes to the lowest-numbered; with two particles both neighbours are the other one.
- **Move events** carry every number the step panel needs: r₁ and r₂ (drawn r₁x, r₁y, r₂x, r₂y), the three parts, their sum, the limit and which parts it cut, x + v before the walls, the place and velocity after, and each wall (absorb or reflect, and whether a reflection stopped at the far wall).
- **Evaluate events** give the fitness (null outside the bounds when particles fly) and the personal best before. A personal best moves only to a strictly better place.
- **Replay.** `replaySwarm(setup, before, events, topology)` gives the swarm part of the way through an iteration. A moved particle's fitness reads null until it is evaluated.
- **Measures:** spread (mean distance to the centre), mean speed, mean fitness now (of those evaluated), mean personal best, how many are outside.
- **Defaults:** w 0.7298 (falling to 0.4 when asked), c₁ = c₂ = 1.49618, the swarm, absorb, no speed limit, 100 iterations, stop within ε off with ε = `landscapeDefaultEpsilon`; 20 particles with velocities uniform in ±range/4.
- **Validation** in words; setup differences name function, particles, velocities. A warning when w ≥ 1 with no speed limit.
- **Names** carry `Pso`/`swarm` where another engine already exports one (`PsoSetupEvent`, `replaySwarm`, `swarmStateOf`).

Checks:
- 25 unit tests: hand-worked moves (each part; absorb; reflect; a reflection past the far wall; the speed limit; flying out, not evaluated, personal best kept); shares on the swarm and the ring with ties; the inertia's fall; the stops; reproducibility; events regenerated from a snapshot; replaying every iteration of a run, and part of one.
- A temporary test (not kept, since it read the mock) ran the engine and the mock's `pso.js` side by side: 4 functions × 9 option sets (standard, ring, reflect, fly, speed limit, falling w with c = 2, cognitive only, social only, zero starting velocities with 7 particles) × 3 seeds × 100 iterations. Every position, velocity, fitness, personal best, the best so far and the spread were identical, so the mock's measurements in `../mock/README.md` hold for the app.
- Mutations: 10 tried, 10 caught.
