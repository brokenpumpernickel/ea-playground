# 03 CGP engine: the (1 + λ) strategy in the run layer

Status: ready-for-agent
Type: task
Blocked by: 02
Spec: ../spec.md

## What to build

The random start, point mutation with recorded draws, the (1 + λ) selection with ties and neutral drift, events for the stages mutation, evaluation and selection, the stop criteria, and the `Algorithm` implementation.

## Done when

- The events replay to the states; the draw order is as the spec says.
- Seeded runs are identical by micro-step, stage, generation and playback tier; mutation off draws nothing.
- The measured solve rates over seeds 1 to 100 are recorded.

## Comments
