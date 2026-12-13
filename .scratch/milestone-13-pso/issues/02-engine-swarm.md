# 02 Particle swarm engine

Status: open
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
