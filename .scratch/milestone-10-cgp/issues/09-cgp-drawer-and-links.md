# 09 The parameter drawer and share links

Status: resolved
Type: task
Blocked by: 07
Spec: ../spec.md

## What to build

A CGP drawer (task, grid, gates, seed as a reset; children, mutation, accepting equals, limit at the next boundary) and share links that carry a CGP run.

## Done when

- Every setting round-trips; a bad link is said in words; GA links are unchanged.

## Comments

## Answer

**Drawer** (`src/ui/cgp/CgpDrawer.svelte`, form logic in `drawer-model.ts`): task, rows, columns, XOR (circuits only) and seed restart the run after the usual notice; children, mutation on/off, the per-gene probability, accepting equals and the generation limit apply from the next generation, with the "pending · was → now" tags. The probability row says what it comes to ("55 genes, so 2.75 change per child on average").

**Links:** `{v:1, problem:'cgp', setup, params, seed}` (`src/ui/cgp/link.ts`), read strictly with every problem named; the shared checks moved to `src/ui/link-checks.ts`. GA links are unchanged. One GA-visible difference: the "Unknown problem" message now lists "cgp" too.

**Two layout bugs found on screen and fixed**
- The genotype strip was clipped top and bottom whenever it needed two rows: on 5 × 10, and also on grids with 22 groups (4 × 5 with two outputs), which still used full-size groups.
- On five rows, node addresses collided with the gate names.

**Checks:** 11 mutants, all caught; 2,538 unit tests; `npm run check` clean; the whole end-to-end suite, 1,121 passed and 57 skipped (new: `cgp-drawer.spec.ts`, `cgp-layout.spec.ts`, which measures the genotype strip on five grids, plain and projector).

Eight children on screen: they fit; the card text is small there (the price of eight).
