# 08 The program over time

Status: resolved
Type: task
Blocked by: 07
Spec: ../spec.md

## What to build

The activity of each node by generation, the error curve on the same axis, and a thumbnail for each improvement; click or use the keyboard to jump.

## Done when

- The timeline agrees with the snapshots; long runs (2000 generations) stay responsive.

## Comments

## Answer

"The program over time" (`OverTimePanel.svelte`, `over-time-model.ts`): a thumbnail for the first parent and every improvement, the error as a step curve on a square-root scale, and a row per node showing when it was in use and where its genes changed.

- The timeline stops at the last generation whose outcome has been seen: a generation still being made is not given away.
- A frame, a click on the plot, or the keyboard (arrows, Page keys, Home, End) goes to a generation. The frames are one tab stop.
- At 2,000 generations: the model is quick (tested), the run gets there in under a second at Max, and a step takes 6 to 17 ms.
- The history bar at the bottom (shared with the GA) now leaves out stage ticks in cells under 18 px and generation ticks under 6 px (at 2,000 generations it drew thousands of lines on every tick), and leaves out a label that would be cut at an end.
- 8 model tests, 1 history test, 2 end-to-end tests; screenshots viewed (solved, projector and dark, 2,000 generations). 8 mutants; one survived the first run and is now covered, all caught.
- `npm run check` clean, 2,522 unit tests pass.
