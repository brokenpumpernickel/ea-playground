# 07 The run over time

Status: resolved
Type: task
Blocked by: 06
Spec: ../spec.md

## What to build

The bottom panel: the value now and the best so far by block, the share of outcomes per block, and up to five pictures of the solution along the run, which can be clicked to go there.

## Done when

- The curves end at the cursor's values; the pictures are of recorded blocks and clicking one moves the cursor.

## Comments

## Answer

The "Over time" panel (`time-model.ts`, `TimePanel.svelte`), under the three panels.

- **Curve**: the value after each block, ending at the values under the cursor, with the best so far dashed on the landscape and the tour (a Datasaurus has no separate best) and the shortest known tour as a line on a map.
- **Shares**: for each finished block, how much of it was taken as better, taken although not better, and (Datasaurus) refused by the statistics; what is left was refused by the rule.
- **Pictures**: the start, a tenth, a quarter, half way and the newest block, as far as the run has got; the one under the cursor shows the cursor's own solution. A click on a picture or the chart goes to the end of that block.

Pictures of a tour and of a walker are drawn too, for tickets 08 and 09.

**Checked**: 22 mutations of the model, one survives and changes nothing (a block counted twice is dropped again).

Unit 2,650 passed (157 files); e2e 1,171 passed, 59 skipped; `npm run check` 0 errors.
