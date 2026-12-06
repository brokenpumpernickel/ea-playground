# 07 The children and the three stages

Status: resolved
Type: task
Blocked by: 05, 06
Spec: ../spec.md

## What to build

A card per child (thumbnail, genes changed, error, verdict), the narration of each micro-step, picking a child to look at, and the pending chip.

## Done when

- Every sentence and verdict follows the events, including ties, silent mutations, "kept" and switched-off mutation.

## Comments

## Answer

The children panel (`ChildrenPanel.svelte`): a card per child and the narration, from `children-model.ts` and `thumb-model.ts`; the session names the settings waiting for the next generation.

- A card appears when its child is made, gets its error and verdict (▲ better, ≈ new program, same error, = same program, ▼ worse) when it is evaluated, and "→ parent" at selection. Clicking one shows it in the graph, genotype and behaviour; the next move of the cursor follows the run again.
- Sentences for every case the events can give: the start; mutation (up to three changes written out, an unchanged copy, mutation off); evaluation (each verdict, an exact copy); selection (better, equal with the same program = neutral drift, equal with another program, equals refused, worse, a tie, solved). A past generation is narrated with the settings it was made with.
- 19 model tests, 2 end-to-end tests; screenshot viewed. 10 mutants; three survived the first run and are now covered, all caught.
- `npm run check` clean, unit suite green. Eight children on screen are looked at in ticket 09, when the setting has a control.
