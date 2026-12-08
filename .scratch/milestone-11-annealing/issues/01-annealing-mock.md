# 01 The simulated annealing mock

Status: resolved
Type: review
Blocked by: —
Spec: ../spec.md

## What to build

A clickable mock at 1920×1080 of the annealing screen for the three examples (the solution, the move being judged, the rule and temperature, the run over time), with drawing of a Datasaurus target, running a real small annealing, with the decisions to review (`../mock/README.md`).

## Done when

- The instructor has reviewed the mock and decided.

## Comments

Built. Screenshots in `../mock/screenshots/`, no page errors. `../mock/smoke.mjs` checks that stepping back shows the same screens (within a block, across blocks and after a jump), that the five statistics hold at the end of every shape under every rule, that play and pause behave, and that drawing sets or leaves the target. It found that the "plain cloud" start froze the page; fixed.

## Answer

Reviewed: "Yes to all, go ahead". All eight decisions of `../mock/README.md` stand as recommended; they are folded into `../spec.md`, which lists tickets 02 to 14.
