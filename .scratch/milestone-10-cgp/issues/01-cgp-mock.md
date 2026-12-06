# 01 The CGP mock

Status: resolved
Type: review
Blocked by: —
Spec: ../spec.md

## What to build

A clickable mock at 1920×1080 of the CGP screen (program graph and genotype, behaviour and code, children, the program over time) running a real small CGP, with the decisions to review (`../mock/README.md`).

## Done when

- The instructor has reviewed the mock and decided.

## Comments

Built. Screenshots in `../mock/screenshots/`, no page errors, controls checked by `../mock/smoke.mjs` (stepping three generations forward and back gives the same screens; graph, genotype and code agree on the nodes in use; jumps and play/pause behave).

## Answer

Reviewed with "Yes to all, go ahead": the layout as shown, the functions and targets, error and success, mutation, stepping, defaults, the timeline and the grids as listed in `../mock/README.md`. Recorded in the spec's Decisions.
