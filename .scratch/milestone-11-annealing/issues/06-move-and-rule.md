# 06 The move being judged, the rule and the temperature

Status: resolved
Type: task
Blocked by: 05
Spec: ../spec.md

## What to build

The move panel (proposal, comparison with p and the draw, statistics, outcome with its reason) and the rule panel (p against how much worse for the three rules with this move marked, the temperature schedule with the current block, the block's tally). The rule chosen from the transport.

## Done when

- Each phase reveals its part and nothing later; a refused or bypassed part says so.
- Numbers agree with the events; tiny chances and equal-looking values stay readable.

## Comments

## Answer

Built the two panels beside the data.

**The move** (`move-model.ts`, `MovePanel.svelte`): one card per phase, filled as Step reaches it. Propose names the point and where it goes, with a small compass (the step against the way to the shape). Judge gives the two distances, better/worse, the rule's chance in words and, when a number was drawn, a bar for p with a mark for u. Statistics shows the five numbers the move would leave against what they must read, or says there was nothing to check. A banner says what became of the move.

**The rule** (`rule-model.ts`, `RulePanel.svelte`): the chance of taking a move against how much worse it is, for all three rules at this block's temperature, with the move on show marked; the cooling schedule with the block marked (none under only-better); the block's tally. The rule list is here: a change waits for the next block and says so, or asks first when it would discard later blocks.

**Found in the rendered screenshots and fixed**
- The statistics table inherited the app's table styles and ran under the outcome banner. It now lies on its side, two rows high.
- The "from the next block" note never appeared in the middle of a block (it depended on being at the live end).
- The rule list kept the new choice after a Cancel on the discard notice.
- The panel title wrapped onto two lines.

**Checked**: unit 2,639 passed (156 files); e2e 1,168 passed, 59 skipped; `npm run check` 0 errors; 30 mutations of the two models, none survive.

One departure from the ticket: it put the rule list in the transport. It sits in the head of the rule panel instead, beside what it changes, and the shared transport stays as it is.
