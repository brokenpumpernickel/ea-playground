# Milestone 10: Cartesian genetic programming

Status: specified from the grill (round 1 "Yes to all") and the reviewed mock ("Yes to all, go ahead"). Next: the tickets in order.

Vocabulary follows `CONTEXT.md`. New terms for the glossary when built: **Cartesian program**, **node**, **address**, **node in use**, **silent mutation**, **neutral drift**, **(1 + λ) strategy**.

## Problem

The instructor wants an example of Cartesian genetic programming (CGP), with a visualisation of how the evolving program changes over time.

## Goal

A new entry in the problem menu, *Cartesian GP*, that evolves a small program on a grid of nodes, either a formula fitting a curve or a logic circuit matching a truth table, and shows the genotype, the program, its behaviour and its history.

## Decisions

- **Genotype.** A string of whole numbers: for each node a function gene and two connection genes, then one address per program output. Addresses number the program inputs first (from 0), then the nodes column by column. A node may connect to the inputs and to nodes of any earlier column.
- **Program.** Only the nodes that an output depends on are **in use**; the others are kept and mutate freely.
- **Grid.** 1 to 5 rows by 1 to 10 columns; default 3 × 6. Part of the setup (a change is a reset).
- **Curve tasks.** Inputs x and the constant 1; functions + − × ÷, where ÷ gives 1 when the divisor's size is below 0.000001; 21 points evenly spaced on −1 … 1. Targets: x² + x, x⁴ + x³ + x² + x (default), x⁶ − 2x⁴ + x².
- **Circuit tasks.** Half adder (inputs a, b; outputs sum, carry), 3-bit even parity, full adder (inputs a, b, c; outputs sum, carry). Gates AND, OR, XOR, NAND, NOR; XOR can be removed (a setup setting).
- **Error.** Curves: the sum over the points of |program − target|; one point never counts more than 1000 (an overflow or an undefined value counts as 1000), so that errors stay finite. Circuits: the number of wrong output bits. Lower is better on screen; the engine's fitness is the negative of the error. Two errors are equal when they differ by less than 1e-9.
- **Solved.** Curves: every point within 0.01. Circuits: no wrong bit. Solved is a stop criterion, reported and not enforced, as is the generation limit.
- **Strategy.** One parent and λ children (default 4, 1 to 8), no crossover. The best child replaces the parent if it is better, or, with "accept equally good children" on (default), if it is as good. Ties among the best children are broken by one draw.
- **Mutation.** Each gene independently with probability p (default 0.05): one draw u per gene, in gene order, and for a gene that mutates (u < p) one more draw that picks a different valid value. Off: the children are copies and nothing is drawn.
- **When changes apply.** Children, mutation, accepting equals and the generation limit at the next generation boundary; task, grid, gates and seed by a reset.
- **Stages.** Mutation, evaluation, selection; one micro-step per child in the first two, one in selection. A child is *better*, *worse*, *the same program* (only unused genes changed) or *a new program with the same error*.
- **Views** (as the mock): the program graph with its genotype; the behaviour (curve or truth table) with the program as code; the children; and the program over time (activity of each node by generation, the error curve, a thumbnail for each improvement).
- **Defaults and seed.** Quartic, 3 × 6, 4 children, p = 0.05, accept equals, limit 2000, seed 42.
- **Links and presets.** A CGP run is shared as a link like any other; a few presets with measured, asserted texts.

## Architecture

A second algorithm beside the GA, as ADR 0003 foresaw: a DOM-free CGP engine (`src/engine/cgp/`) implementing the run layer's `Algorithm` contract. In the UI the cursor, playback and notices of the session become a shared part, with a GA session and a CGP session on top; the app shows one of the two screens. ADR 0008 records it (ticket 04).

## Out of scope

Crossover for CGP; functions of one input or of more than two; evolved constants; regression in several variables; a user-defined target or truth table; "mutate until an active gene changes"; hand-editing a genotype; a focus view.

## Acceptance criteria

1. **Nothing else changes.** Every GA run, event, golden file, link and test of milestones 1 to 9 is as before, apart from the problem menu gaining an entry.
2. **Correct programs.** Decoding, which nodes are in use, every function and every error are hand-worked on small genotypes.
3. **Faithful events.** The events replay to the states; every changed gene, error, tie and replacement shown on screen is the engine's.
4. **Reproducible.** A seeded run is the same stepwise, by stage, by generation and at every playback tier.
5. **Views.** The graph, the genotype and the code agree on the nodes in use and the changed genes; the history agrees with the snapshots; no overflow or overlap at 1920×1080 and 1366×768, projector mode or not, for every grid size and task.
6. **Accessibility.** Names, tables or sentences for the graph, the timeline and the cards; keyboard only; reduced motion; colour never the only carrier.
7. **Links and presets.** Every setting round-trips; a bad link is said in words; preset texts are asserted number by number.
8. **Hosting.** The published site is checked; the instructor steps through a curve and a circuit.

## Tickets

01 mock · 02 engine: programs · 03 engine: evolution · 04 the shell serves two algorithms · 05 program view · 06 behaviour view · 07 children and stages · 08 the program over time · 09 drawer and links · 10 presets · 11 review.
