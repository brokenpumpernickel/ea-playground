# 13 Review

Status: resolved
Type: task
Blocked by: 12
Spec: ../spec.md

## What to build

Accessibility, geometry at both sizes, projector mode, dark theme, reduced motion, a classroom scenario with screenshots, README, CONTEXT.md terms, the spec's "As built", and the published-site checks.

## Done when

- The acceptance criteria of the spec are checked one by one.

## Comments

## Answer

Reviewed. The new checks found faults, all fixed:

- On the landscape the names of the walker, the proposal and the best place lay on one another, and were clipped at the edges of the heatmap. They are now placed by `src/ui/anneal/names.ts`; the walker on its best place is named once ("walker · best").
- The radius by the ring was cut off at the top edge (this also affected the niche radius).
- "2,000,000 moves" did not fit under a picture (now "2M moves").
- On a circle map the chart's axis could write the same length twice in one place.

Added: `anneal-geometry`, `anneal-a11y`, `anneal-scrub` and `classroom-m11` browser specs, three annealing links in `published.spec.ts`, the glossary terms, README and the spec's "As built" with the evidence for each acceptance criterion.

Criterion 8 still includes the instructor's step-through (ticket 14).
