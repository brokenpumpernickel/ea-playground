# 10 Drawing a target

Status: resolved
Type: task
Blocked by: 05
Spec: ../spec.md

## What to build

Draw mode on the Datasaurus plot: strokes with mouse, pen or touch, undo, clear, "fit it to the statistics" with the fitted outline shown, a note when the drawing is too slanted to be reached, and Use (a reset, with the usual notice).

## Done when

- The points are judged against exactly the outline shown; a drawing without fitting is used as drawn.
- Drawing is possible without a mouse in some form (a stated limit otherwise) and never blocks the keyboard.

## Comments

## Answer

**Draw your own…** in the Target list turns the Datasaurus picture into a drawing board and pauses the run. The readout column becomes the drawing's controls: the "fit it to the statistics" box, notes, a count of points, Undo stroke, Clear, Use this shape and Cancel.

- What you draw is dotted; what the points will aim for is the thick orange outline. A test checks that after Use the run's outline is the very one shown, fitted or not.
- Use is a restart with the usual notice. Refusing the notice keeps the drawing. Using what is already running just closes the board.
- A used drawing stays in the list as **Your drawing**, also after another shape or example. It is lost on leaving simulated annealing from the menu.
- Mouse, pen and touch go through pointer events (`touch-action: none` while drawing). Pen and touch were not tried on real hardware.
- Keyboard: Tab to the picture, arrows move a pen (Shift: further), Space or Enter puts it down or lifts it, Backspace takes back a stroke. **Limit:** a keyboard line runs only across or up and down; slopes are staircases. Other keys keep their meaning.
- At most 600 points (`annealLimits.drawingPoints`), so that a link can carry a drawing (ticket 11). A dragged line keeps a point every 2 units.

Notes shown for a drawing: its correlation next to the data's, and a warning when it is more than 0.25 off, or when unfitted and a mean or spread is more than 5 off. Both warnings say "expect", not "cannot": points need not be spread evenly along a shape. Measured on the default run (seed 1, 300,000 moves, points more than 2 units off the shape out of 142): fitted ring 0, fitted square 8, fitted corner triangle (r = 0.51) 40, fitted diagonal line 81, unfitted large ring 117, unfitted small triangle 141.

Checks: 11 unit tests, 7 browser tests, 14 mutations (all caught), screenshots in light, dark and projector sizes. The first screenshots showed the notes clipped by an old global style and, at projector size, the buttons pushed off the panel; both are fixed and the second has a test.
