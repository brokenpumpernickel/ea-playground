# Milestone 11: simulated annealing

Status: specified from the grill (round 1 "Yes to all, go ahead") and the reviewed mock (all eight decisions, "Yes to all, go ahead").

Vocabulary follows `CONTEXT.md`. New terms for the glossary when built: **move**, **block**, **temperature**, **cooling schedule**, **acceptance rule**, **target shape**.

## Problem

The instructor wants simulated annealing with some examples, one of them the Datasaurus, with the shape the points should end up in drawn.

## Goal

A new entry in the problem menu, *Simulated annealing*, with three examples: one walker on a 2-D landscape (the introduction), a tour on the app's maps, and the Datasaurus. Every move can be followed: what is proposed, how it is judged, what happens.

## Decisions

- **Examples.** Landscape (two peaks by default, Rastrigin, Himmelblau; heatmap and surface), TSP (the app's maps, berlin52 by default; the moves are the GA's swap, inversion and insertion), Datasaurus.
- **Rules.** A switch between Metropolis (p = 1 if not worse, else exp(−Δ/T)), the paper's fixed chance (p = 1 if strictly better, else T) and only better. Metropolis by default, except Datasaurus, which starts with the fixed chance and says that it differs. The draw u is made only when 0 < p < 1, and the move passes when u < p.
- **Temperature.** One temperature per block of moves. Start, end, curve (geometric, linear, smooth, constant) per rule, stretched over the planned number of blocks; after them it stays at the end value. Metropolis: geometric, textbook values per problem. Fixed chance: 0.4 to 0.01 in an S-curve (TSP: 0.4 to 0.0001, geometric).
- **Moves.** Every proposal is a move, refused ones included.
- **Stepping.** Cycle = block, stage = move, micro-steps = propose, judge, (statistics,) apply: Step shows the next phase, Move makes a whole move, the third button a block (1,000 moves; 20 on the landscape). Playback tiers: phase, move, block, many blocks.
- **Parameters.** Rule, temperatures, curve, moves per block, number of blocks, step size and kind of move apply at the next block; problem, function, map, target, drawing, start and seed need a reset.
- **Datasaurus.** The 142 `dino` points (MIT notice shown in the app; credit to Alberto Cairo and to Matejka and Fitzmaurice). A move takes one point a small normal step (redrawn while it would leave −9…109; the mock had −8…108, which cut the tips of the slanted lines by 0.3). The fit is the point's distance to the nearest part of the target. A move that passes the rule is refused if any of mean x, mean y, sd x, sd y or Pearson's r would read differently to two decimals, further digits cut off.
- **Targets.** The paper's eleven shapes and the student's drawing, each moved and stretched (per axis) to the data's means and spreads; a drawing can be left as drawn. Start from the dinosaur or a plain cloud with the same statistics.
- **Layout** (as the mock): the solution; the move being judged; the chance of a worse move, the temperature and the block's tally; the run over time with pictures.
- **Links and presets.** Shared as a link (carrying the drawing); presets with measured, asserted texts.

## Architecture

A third algorithm (ADR 0003 names it): a DOM-free engine in `src/engine/anneal/`, a session and screen of its own (ADR 0008). A block of 1,000 moves is a cycle of 1,000 stages, which the run layer and the history strip must carry cheaply; the shell's words (block, move, step) come from the session. ADR 0009 records the mapping.

## Out of scope

Restarts and reheating; adaptive temperature; moving more than one point at once; the paper's other statistics or its line-based moves; a user's own data set; comparing two runs side by side; a focus view.

## Acceptance criteria

1. For a given configuration and seed a run is reproducible, and scrubbing back shows exactly what was shown.
2. At every block of a Datasaurus run the five statistics read as the dinosaur's (or the cloud's) to two decimals.
3. Each move shows the proposal, the values compared, p, the draw when there was one, and the outcome with its reason; a refused move stays visible.
4. Each rule gives the probabilities stated above; the temperature shown is the one used.
5. The target on screen is the one the points are judged against.
6. A share link reproduces the run, drawing included.
7. Preset texts agree with the engine's numbers.
8. The screen works at 1920×1080 and 1366×768, in both themes and in projector mode, with a keyboard, and with reduced motion.

## Tickets

02 engine: rules, schedule, landscape and tour · 03 engine: Datasaurus · 04 run layer and shell for a third algorithm · 05 screen: the Datasaurus · 06 the move and the rule · 07 the run over time · 08 landscape view · 09 tour view · 10 drawing a target · 11 parameters and share links · 12 presets · 13 review · 14 instructor's step-through.

## As built (recorded at the end of the milestone)

- **Picture of the Datasaurus.** Points stay within −9…109 (the mock had −8…108). Drawings are kept in whole units, at most 400 points.
- **Rule choice.** In the head of the rule panel, beside the curve it changes, not in the transport row.
- **Step size** is limited to 100, since a much larger one could stall the search for a step that stays in the picture.
- **Measured, landscape** (two peaks, seeds 1 to 100): the walker ends on the high peak 40 times with annealing, 14 with only better; never cooled, it visits the peak in 99 runs and ends there in 5. **Tour** (berlin52, seeds 1 to 30): the optimum 19 times with annealing, never with only better. **Datasaurus** (star, 10 seeds): the paper's rule leaves at most one point behind, only better 8 to 13. The preset seeds were chosen to show a clear difference, and the texts give the figures beside the single run.
- **Drawings do not all succeed.** Measured over seeds 1 and 2: a circle and a house end at an average distance near 0.01 with no point more than 1 unit off; a heart ends at 0.09–0.25 with 5–7 points more than 1 off; a face with eyes and a mouth at 0.45–0.54 with 6–9. Why the harder shapes leave points behind was not established.
- **Differences from the shell the GA uses.** No keys E (focus view) or F (function). With a preset loaded its name replaces the line under the title.
- **Shared with the GA, changed here.** The radius written by a ring on the heatmap (also the niche radius) now stays inside the plot, going below the ring at the top edge.
- **Not checked.** Drawing with a pen or by touch on real hardware. The keyboard pen draws level and upright steps only.
- **Evidence.** Criterion 1 by `annealing.test.ts`, `session.test.ts` and `anneal-scrub.spec.ts`; 2 by `datasaurus.test.ts` and `anneal-datasaurus.spec.ts`; 3 by `anneal-move.spec.ts`; 4 by `rules.test.ts` and `annealing.test.ts`; 5 by `saurus-model.test.ts`, `drawing-model.test.ts` and `anneal-draw.spec.ts`; 6 by `link.test.ts`, `anneal-drawer.spec.ts` and `published.spec.ts`; 7 by `presets*.test.ts`; 8 by `anneal-geometry.spec.ts`, `anneal-a11y.spec.ts`, `classroom-m11.spec.ts` (with `screenshots/`) and the instructor's step-through.
- **Changed after the review: the picture is wider than it is tall.** The instructor saw the star squished. A unit of x is now drawn 1.6 times as long as one of y (the ratio of the data's spreads), so a shape fitted to the statistics keeps its proportions. Distances are still measured in the data's own units, so on screen a sideways gap looks 1.6 times as long as an equal upright one.
