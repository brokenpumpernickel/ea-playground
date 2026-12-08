# 11 Parameters and share links

Status: resolved
Type: task
Blocked by: 07, 08, 09, 10
Spec: ../spec.md

## What to build

The parameter drawer (rule, temperatures and curve, moves per block, blocks, step size, move; problem, function, map, target, start and seed behind a reset), pending changes, and share links that carry the whole configuration and the drawing.

## Done when

- A link opens the same run; a broken or foreign link explains itself; a long drawing stays within a usable link length.
- Changes wait for the block boundary or ask for a reset, as the spec says.

## Comments

## Answer

**Parameter drawer** for annealing: share, run setup (example, function / map / target and start, seed: behind "Apply and restart"), rule and temperature, and moves (per block, number of blocks, step size or kind of move: from the next block).

- Choosing another example, function or map in the drawer brings that one's own parameters, as the lists on the screen do; those fields then say "for the new setup, from its restart" and nothing of them touches the running run. Going back restores the run's.
- A change made with a list on the screen (rule, kind of move) shows in the open drawer.
- Pending tags mark the field that waits, with "from → to".
- A drawing cannot be edited in the drawer; the Target help says where to draw one.

**Share links** carry setup, parameters, seed and, when the points aim for it, the drawing. A damaged or foreign link names every problem and opens the usual defaults.

- The drawing is written as steps from point to point, about two characters each. To keep the longest one under the 2,000 characters the app warns about, drawn points are now whole units (about four pixels) and a drawing has at most **400** points (ticket 10 said 600). A drawing made of unusually long jumps could still pass 2,000; the usual warning then says so.
- New limit: step size at most **100** (the picture is 118 wide). A hand-edited link with a huge step would otherwise have frozen the Datasaurus, which redraws a step until it lands inside.

Checks: 18 unit tests, 9 browser tests, 22 mutations (all caught), screenshots of the drawer.
