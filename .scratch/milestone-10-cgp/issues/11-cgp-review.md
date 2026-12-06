# 11 Review: accessibility, projector, classroom scenario, docs, published site

Status: awaiting the instructor's step-through
Type: task
Blocked by: 10
Spec: ../spec.md

## What to build

The accessibility and projector pass, geometry at both sizes, a classroom scenario with screenshots, glossary, README, the published-site check.

## Done when

- All suites pass; the instructor steps through a curve and a circuit.

## Comments

- Seen at ticket 09 (5 × 10 full adder, projector): in "The program over time" the "wrong" label is tight against the panel edge, and "n3" and "n52" crowd their neighbours. Check here.

## Answer

Everything but the instructor's step-through is done.

- **Accessibility** (`e2e/cgp-a11y.spec.ts`): no unnamed controls; sentences or tables for the graph, the curve, the truth table, the timeline and the cards; keyboard only; focus outlines; nothing moves with reduced motion. Added: the timeline says which nodes are in use; "1 node", not "1 nodes"; changed nodes in the small pictures are round, so they do not rely on colour.
- **Geometry** (`e2e/cgp-geometry.spec.ts`: every task, extreme grids, a long film, projector and not, both sizes). It found and now guards against: the "new program, same error" badge spilling out of its panel; the winner's line cut in projector type; the last timeline tick cut at 2000; node names colliding on tall grids; captions of the film frames on their borders.
- **Also fixed from the screenshots:** four-figure generation labels of the history bar colliding in projector type (the bar is shared with the GA); with a preset loaded, a formula running into its operator list under the title.
- **Classroom scenario** (`e2e/classroom-m10.spec.ts`, nine screenshots in `../screenshots/`): a formula stepped decision by decision to its solution and back to generation 131, the two drift presets, a change that waits for the next generation, a link opened in a fresh page, all compared with the engine.
- **Docs:** glossary, README, the spec's "As built" notes.
- **Checks:** 2,557 unit tests; `npm run check` clean; 1,158 end-to-end tests (59 skipped without their switches).
- **Published site:** two CGP link checks added to `published.spec.ts`; after the deploy, all 19 published tests pass against https://brokenpumpernickel.github.io/ea-playground/.

**For the instructor:** step through a curve (preset "Building a formula") and a circuit (the two "Drift" presets) in projector mode.
