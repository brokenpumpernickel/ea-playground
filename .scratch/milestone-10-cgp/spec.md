# Milestone 10: Cartesian genetic programming

Status: mock built, awaiting the instructor's review (ticket 01). Not yet ticketed beyond that.

## Problem

The instructor wants an example of Cartesian genetic programming (CGP), with a visualisation of how the evolving program changes over time.

## Decisions (grill, round 1, all as recommended: "Yes to all, go ahead")

- **Both kinds of task:** symbolic regression (a curve) and logic circuits (a truth table), regression first.
- **The standard (1 + 4) strategy:** one parent, four mutated children, no crossover; the best child replaces the parent if it is at least as good. "Accept equally good children" is a switch, so that neutral drift can be compared.
- **Four views of change:** the program graph (nodes in use lit, changed genes marked, neutral changes named), the behaviour with the program as code, an activity timeline (node by generation), and a thumbnail for each improvement.
- **Grid:** adjustable, 3 rows × 6 columns by default, at most 5 × 10; a node may connect to the inputs and any earlier column.
- **Place in the app:** a new entry in the problem menu with its own layout, with the same seed, share links and presets.
- **Mock first** (`mock/`), before building.

## Proposed (round 2, to be settled with the mock)

Function sets, targets, error and success, mutation, stepping and defaults: see "Decisions to review" in `mock/README.md`.

## Approach (to be confirmed)

A second algorithm beside the GA, as ADR 0003 foresaw: a DOM-free CGP engine that implements the run layer's `Algorithm` contract, so that stepping, playback tiers, history, seeds and reproducibility come from what exists. The GA's session, panels and drawer are built around GA parameters, so CGP gets its own, sharing the top bar, the transport and the history strip. Existing GA runs, links and golden files must not change.

## Out of scope (for now)

Crossover for CGP, functions with other than two inputs, evolved constants, several-variable regression, a user-defined target, "single active mutation".
