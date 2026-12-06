# 06 The behaviour view: curve or truth table, and the program as code

Status: resolved
Type: task
Blocked by: 04
Spec: ../spec.md

## What to build

The target and program curves with the differences (or the truth table with wrong bits marked), and the program as numbered lines with the lines that differ from the parent marked. Nothing is revealed before evaluation.

## Done when

- Curve points, truth table cells and code lines equal the engine's.

## Comments

## Answer

The behaviour panel (`BehaviourPanel.svelte`) from `behaviour-model.ts` (curve or truth table) and `code-model.ts` (the program as code).

- Curve: target dashed with its 21 points, the program solid (orange for a child), the parent before faint, a line for each difference. The frame depends on the task only; a value beyond it is drawn at the edge and the chart says so. A hidden table gives the numbers.
- Circuit: the truth table with ✓ / ✕.
- A child that has not been evaluated has no error, no curve and "?" in the table.
- Code: the nodes in use and the outputs, with added, changed and removed lines marked and counted.
- 11 model tests, 2 end-to-end tests against the engine's run; screenshots viewed, which led to a lower bottom of the frame (y = x was clipped) and a missing space. 9 mutants, all caught.
- `npm run check` clean, 2,494 unit tests pass.
