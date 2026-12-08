# 08 The landscape walker

Status: resolved
Type: task
Blocked by: 06
Spec: ../spec.md

## What to build

The landscape example on the app's heatmap and 3-D surface: where the walker is, the proposed place, the places it has stood on, the last moves, the best so far; the function chosen from the transport; its move and snapshot pictures.

## Done when

- Both views show the same places in the same direction (maximise or minimise); inspecting a place gives x, y and f.

## Comments

## Answer

The landscape example, on the app's own heatmap and surface (`walker-model.ts`, `WalkerPanel.svelte`; both pictures gained a hook for drawing over them).

- **On both pictures**, in the same places: the walker, the proposed place (or the refused one, crossed), the best so far, every place it has stood on (newest 2,000), a line through its last 12 moves, and on the heatmap a ring of one step, σ. Brighter is always better; a minimised function says fitness = −f.
- **Cards**: f where it stands and which way is better, the best so far, where it stands, and x, y and f under the pointer.
- **Function** is chosen in the panel head and brings its own step, temperatures and length (they are in its units), keeping the rule and the seed.
- **Example** is chosen in the panel head too. The menu now opens the landscape (the introduction); each example starts with its own rule, settings and seed, so the Datasaurus always begins with the paper's rule. The TSP joins the list in ticket 09.
- The "Over time" pictures of a walker show it on the function.

**Checked**: 19 mutations; one survives and changes nothing (the outer loop is bounded by the inner one too).

Unit 2,660 passed (158 files); e2e 1,176 passed, 59 skipped; `npm run check` 0 errors.
