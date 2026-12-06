# 02 CGP engine: genotypes, programs and their error

Status: resolved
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

## Answer

`src/engine/cgp/program.ts`: the six tasks, the nine functions, the genotype layout (`cgpShape`, `cgpGeneInfo`, `validValues`, `checkCgpGenes`), the nodes in use, running a program, the error, "solved", and the validation of a setup in words.

- 24 tests, hand-worked: every gate's table and protected division, which values each gene may take, nodes in use, a hand-made solution of each of the six tasks on the default 3 × 6 grid, the errors of a curve and of a circuit.
- Overflow is possible within ten columns (1 ÷ x squared nine times is 10^512 at x = 0.1), so the cap of 1000 per point matters. An undefined value cannot arise within ten columns (infinity can only appear in the last one); the cap covers it all the same.
- Mutation checks: 8 mutants; the first run had two survivors (a node reached only through its second connection; "solved" judged by the total instead of by every point), each now covered, and all 8 are caught.
- `npm run check` clean; 2,431 unit tests pass. The end-to-end suite is not rerun here: the app does not load this code yet (it runs with the next ticket that touches the app).
