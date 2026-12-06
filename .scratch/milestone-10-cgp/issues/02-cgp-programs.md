# 02 CGP engine: genotypes, programs and their error

Status: ready-for-agent
Type: task
Blocked by: 01
Spec: ../spec.md

## What to build

DOM-free `src/engine/cgp/`: the six tasks, the gate and arithmetic functions, the genotype layout (node genes then output addresses), which nodes are in use, running a program on the cases, the error and "solved", and validation of a setup in words.

## Done when

- Hand-worked genotypes give the decoded program, the nodes in use, the outputs and the error.
- Protected division, the cap of 1000 per point and non-finite values are covered.
- A hand-made genotype solves each task (so every target is reachable on the default grid or its need is stated).

## Comments
