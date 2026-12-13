# 05 The particle in focus, and who follows whom

Status: resolved
Type: task
Blocked by: 04
Spec: ../spec.md

## What to build

The middle panel: the move zoomed to x, p, g and the new x with a scale bar, the parts head to tail with their lengths, dashed lines to p and g, the speed limit and the walls; the evaluation (old and new place, the personal best kept or moved); at the start and in the share, who follows whose personal best round a circle, changes marked.

## Done when

- The arrows' ends are the engine's sums (view-model tests); the frame holds every point drawn.
- Each kind is reached by stepping (end-to-end).

## Comments

## Answer

`FocusPanel.svelte`, with the view model `focus-model.ts`. It shows three kinds of picture.

- **A move** ("Particle i's new velocity"):
  - The view is zoomed so that x, p, g, the sum of the parts, where the particle landed and where it is now all fit, at one scale both ways.
  - w·v, the cognitive pull and the social pull are drawn head to tail from x, each labelled with its length; a part of length 0 is left out.
  - The new velocity is drawn from x, with dashed lines all the way to p and to g.
  - The speed limit is marked "without the limit" at the sum it cut. A wall shows "landed here", with a dashed line to where the particle was put.
  - The walls are drawn where they are in view.
  - The scale bar is in the key ("▬ = 0.5"), because at the bottom of the picture it collided with walls.
- **An evaluation** ("Particle i: better than its personal best?"): where the particle was, where it is now, and its personal best. The best is either marked "old p" with "x = new p" beside the particle, or "p (kept)". Outside the bounds it reads "x: outside, not evaluated".
- **Who follows whose best** (the review shortened it from "Who follows whose personal best", which wrapped beside its note): the particles round a circle, 1 at the top and on clockwise, each with an arrow to the one it follows. The followed are filled; in the share, those whose arrow changed are outlined in purple, and the header counts them ("1 followed · 20 changed").

The names of the points are placed by annealing's `placeNames`, after the arrows' labels, so none lies on another.

One decision came up while building: the circle is shown not only at the start and in the share but also on entering the move and the evaluation, the moments before anyone acts (see ticket 03).

Tests:
- 8 view-model tests:
  - the frame and the scale bar;
  - a hand-worked move whose arrows end at the engine's sums (the velocity is (1.5, −1), of length 1.80);
  - the speed limit;
  - a wall, kept in the frame;
  - the circle's places, leads and changes;
  - which picture the cursor gives;
  - an evaluation that moves the personal best, and one that keeps it.
- 1 browser test: stepping reaches the circle, a move, the circle again, an evaluation and the share's circle, and the arrows' ends are the engine's (to 12 digits; head to tail rounds differently in the last bit).
- Mutations: 9 tried, 8 caught. The survivor leaves the landing point out of the frame, but it always lies in the box of x and the parts' sum, because the speed limit only shortens a part of the velocity.
- Screenshots looked at: a move at a wall, one beside two walls with the particle flying, one under the speed limit, an evaluation that moves the personal best, and the circle at the start and in the share.
