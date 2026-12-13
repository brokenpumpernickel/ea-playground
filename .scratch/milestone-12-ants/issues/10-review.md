# 10 Review

Status: resolved
Type: review
Blocked by: 09
Spec: ../spec.md

## What to build

A code review of the milestone; classroom screenshots at 1920×1080 and 1366×768, light and dark, projector; keyboard and reduced motion; the spec's "As built".

## Done when

- Review findings fixed or recorded; the whole suite green; screenshots looked at.

## Comments

## Answer

The review's new checks found faults, all fixed:

- **City numbers lay on one another on burma14** (6 and 12, 1 and 8, 13 and 14). They are now placed by `placeCityLabels` in `tour-model.ts`: the first of eight places around the dot that is clear of other numbers, dots and edges. The numbers no longer catch the pointer, which had blocked pointing at a road under one.
- **The rotated axis labels** of the matrix and the grid stood a pixel outside their pictures.
- **The λ chart's bounds note ran past the chart.** It is now a line of its own: "The bounds keep a chance on every road." (or value).
- **The deposit table** always showed the first nine deposits, so at deposit 14 of 14 the current one was not in it. It now shows the nine around the current one.

Added:
- browser specs: `aco-geometry` (nine setups at 1920 × 1080 and at 1366 × 768 in projector mode, and every preset named), `aco-a11y` (names, the pictures in words, a sign beside the colour, the keyboard, focus outlines, reduced motion), `aco-scrub` (stepping back shows the same screens, compared element by element) and `classroom-m12` (11 screenshots in `screenshots/`, looked at);
- two colony links in `published.spec.ts`;
- the README entry and the spec's "As built".

Criterion 8 still includes the instructor's step-through (ticket 11).
