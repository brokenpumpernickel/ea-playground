# 10 Review

Status: resolved
Type: review
Blocked by: 09
Spec: ../spec.md

## What to build

A code review of the milestone; geometry checks (nothing cut off or overlapping) at 1920×1080 and 1366×768 in projector mode; keyboard and reduced motion; stepping back shows exactly what was shown; classroom screenshots, light and dark; the spec's "As built".

## Done when

- The review's findings are fixed; every check passes; the screenshots have been looked at.

## Comments

## Answer

The review's new checks found faults, all fixed:

- **Arrow labels lay on one another or crossed the picture's edge** in the zoomed move (for example "w·v 3.73" on "new v 2.8" when the two arrows ran together). They are now placed by `placeArrowLabels` (`arrow-labels.ts`): beside the arrow, at its middle if it can, otherwise further along or further out, inside the picture and on no other label.
- **Labels lay on the drawn lines.** The evaluation's "was here = old p" lay on the move's line. Both placers now treat the arrows and the move's line as obstacles. The circle's centre text has a backing, so the chords no longer run through it.
- **The "… out" labels of particles outside the bounds** could leave the plot or lie on one another. They are now placed with the shared placer, inside the plot.
- **The step panel overflowed** on a move with every row, a wall, the note on r₁ and the outcome (seen first at 1366 × 768, then measured to happen at 1920 too). The table's rows and the notes are tighter. A geometry case for this move was added, and fails without the fix.
- **The share's title and its note each wrapped.** The title is now "Who follows whose best", and the note "1 followed · 20 changed".
- **"optimum 0" lay where the f chart's lines converge** on the minimised functions. The optimum is now named in the legend; the f chart is 30 pixels wider to fit it.
- **A picture's caption** ("spread 0.00872") wrapped to a third line.
- **In the drawer, turning on the stop within ε** marked the iterations as waiting ("100 → 100"). Each row now shows its own change ("off → 0.00100031" on ε's row).
- **Two browser tests ticked the trails box and then pressed step keys**, which went to the box. The tests now move the focus first, so they walk the run as intended.

Added:
- browser specs:
  - `pso-geometry`: six setups at 1920 × 1080 and at 1366 × 768 in projector mode, the fullest move at both sizes, and every preset named;
  - `pso-a11y`: names, the pictures in words, outcomes in words, the keyboard, focus outlines, reduced motion;
  - `pso-scrub`: stepping back shows the same screens, element by element, through a whole iteration, on the swarm and on the ring with trails and particles flying out;
  - `classroom-m13`: ten screenshots in `screenshots/`, looked at;
- the README entry, the CLAUDE.md scope line, and the spec's "As built".

Criterion 8 still includes the instructor's step-through (ticket 11).
