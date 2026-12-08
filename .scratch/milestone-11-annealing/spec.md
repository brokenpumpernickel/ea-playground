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
