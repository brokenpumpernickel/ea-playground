# 05 The annealing screen: the Datasaurus

Status: resolved
Type: task
Blocked by: 03, 04
Spec: ../spec.md

## What to build

The menu entry, the annealing session, the app's third screen, and its solution panel for the Datasaurus: points, target shape, the point being moved, the five statistics, the average distance, the licence and credit.

## Done when

- The menu leads there and back with the usual notice; step, move, block, Run, scrubbing and reset work.
- The picture is what the engine holds at the cursor.

## Comments

## Answer

- *Simulated annealing* is in the problem menu; GA and CGP can leave for it and it for them, with the usual notice.
- `src/ui/anneal/`: the session (heading *Block k of 300*, ribbon Propose / Judge / Statistics / Apply, buttons Step / Move / 1,000 moves), the Datasaurus view model and its panel: the points, the target, the point being moved with the way to the shape, the five statistics (flagged when a move would change one), the average distance, credit and the points' licence.
- Target and start are chosen in the panel's header and ask before restarting.
- A screen reader and a pointer get the same state; Parameters opens nothing here until ticket 11.
- 8 new unit tests and 5 end-to-end tests, the points on screen checked against the engine; 11 mutants, two survived (asking to change nothing; the steps of a move without statistics) and are caught now.
- `npm run check` clean, 2,627 unit tests, the whole end-to-end suite green after four older menu tests got the new entry. Screenshots viewed.
