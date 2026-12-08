# 04 Run layer and shell for a third algorithm

Status: open
Type: task
Blocked by: 02
Spec: ../spec.md

## What to build

The run layer and history strip carry a cycle of 1,000 stages cheaply. The top bar, transport, history strip and notices take their words (generation, stage, micro-step), heading and ribbon position from the session, with the present words as the default. ADR 0009.

## Done when

- GA and CGP screens read exactly as before (their tests untouched and green).
- A run of 300 cycles of 1,000 stages builds its history bar without lines finer than can be seen, and equal layouts are held once.

## Comments
