# 09 The tour

Status: resolved
Type: task
Blocked by: 06
Spec: ../spec.md

## What to build

The TSP example on the app's maps: the tour, the roads a proposed move removes and adds, length against the optimum, the best tour; map and kind of move chosen from the transport; its move and snapshot pictures.

## Done when

- The marked roads are exactly the difference of the two tours; a move that gives the same route says so.

## Comments

## Answer

The tour example on the app's maps (`tour-model.ts`, `TourPanel.svelte`), joined to the Example list.

- **Map**: the tour as it stands; for the move on show, the roads it takes away (dashed) and adds (thick), the two stops it names ringed, and a sentence. After a refusal the tour is unmarked and the roads it would have added are dotted. A move that gives the same route says so.
- **Figures**: length now, best so far, the shortest known tour and how much longer the best is. The best tour so far and a shortest tour can be laid under the roads.
- **Map and kind of move** are chosen in the panel head: a map brings its own temperatures (they are lengths) and needs a restart; the kind of move waits for the next block.
- The pictures along the run use the same layout as the map (longitude across for the geographic maps).

**Checked**: 12 mutations, none survive.

Unit 2,668 passed (159 files); e2e 1,181 passed, 59 skipped; `npm run check` 0 errors.
