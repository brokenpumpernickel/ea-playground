# 05 The program view: graph and genotype

Status: resolved
Type: task
Blocked by: 04
Spec: ../spec.md

## What to build

The program graph (nodes in use and not, changed genes, new and removed wires, nodes that came into or went out of use) and the genotype strip, tied together by hover and focus.

## Done when

- The view model is tested against the engine; the screen shows exactly it.
- A text alternative lists every node. Every grid size fits.

## Comments

## Answer

The program panel: the graph (`ProgramGraph.svelte`) and the genotype strip (`Genotype.svelte`), from three pure models: `shown.ts` (which program is on show at the cursor), `graph-model.ts` and `genotype-model.ts`.

- Inside a generation the screen follows the newest thing that happened: the child just made, then the child just scored, then the parent that selection left.
- Marks: nodes in use filled and solid, the others dashed and faded; ✱ for a changed gene, ＋ / − for a node coming into or out of use; a new wire thick orange, a removed one dashed with ✕. "Show unused wiring" is a checkbox.
- Hover or focus links a node, its genotype group and its incoming wires. The strip is one tab stop with the arrows moving along it (so they do not step the algorithm there). A hidden list says every node and output in words.
- The geometry of all 50 grid sizes is tested: everything inside the picture, nothing overlapping, nodes at least 32 px.
- 16 model tests and 4 end-to-end tests against the engine's own run; screenshots viewed (light, dark, projector). 12 mutants; three survived the first run and are now covered, all caught.
- `npm run check` clean, unit suite green. The whole end-to-end suite runs once before these UI tickets are pushed (ticket 09). The dense genotype of the large grids is looked at on screen in ticket 09, when a grid can be chosen.
