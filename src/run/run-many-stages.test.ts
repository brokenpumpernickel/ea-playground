import { describe, expect, test } from 'vitest';
import type { Algorithm } from './contract';
import { createRun } from './run';

/** A cycle of many stages of two micro-steps each, as a block of annealing moves is (ADR 0009). */
interface Event {
  readonly stage: string;
  readonly micro: number | null;
}
const many: Algorithm<null, { stages: number; micros?: number }, number, Event> = {
  start: () => ({ state: 0, events: [{ stage: 'setup', micro: null }] }),
  step: (state, _setup, params) => ({
    state: state + 1,
    events: Array.from({ length: params.stages }, (_, k) => [{ stage: `m${k + 1}`, micro: null }, { stage: `m${k + 1}`, micro: params.micros ?? 1 }]).flat(),
    stops: [],
  }),
  microStepOf: (event) => event.micro,
  setupDifferences: () => [],
  warnings: () => [],
};
const make = () => createRun(many, { setup: null, params: { stages: 1000 }, seed: 1 });

describe('a cycle of a thousand stages', () => {
  test('equal layouts are held once, and a different one is its own', () => {
    const run = make();
    run.forwardCycle();
    run.forwardCycle();
    run.setParameters({ stages: 3 });
    run.forwardCycle();
    run.forwardCycle();
    expect(run.layout(1)).toHaveLength(1000);
    expect(run.layout(2)).toBe(run.layout(1));
    expect(run.layout(3).map((s) => s.stage)).toEqual(['m1', 'm2', 'm3']);
    expect(run.layout(4)).toBe(run.layout(3));
    expect(run.layout(0)).toEqual([{ stage: 'setup', micros: 0 }]);
  });

  test('cycles whose stages differ only in their micro-steps do not share a layout', () => {
    const run = make();
    run.setParameters({ stages: 2 });
    run.forwardCycle();
    run.setParameters({ stages: 2, micros: 3 });
    run.forwardCycle();
    expect(run.layout(1)).toEqual([{ stage: 'm1', micros: 1 }, { stage: 'm2', micros: 1 }]);
    expect(run.layout(2)).toEqual([{ stage: 'm1', micros: 3 }, { stage: 'm2', micros: 3 }]);
  });

  test('the cursor walks it micro-step by micro-step and stage by stage, in both directions', () => {
    const run = make();
    run.forwardMicro();
    expect(run.cursor).toEqual({ cycle: 1, stage: 0, micro: 0 });
    run.forwardMicro();
    run.forwardMicro();
    expect(run.cursor).toEqual({ cycle: 1, stage: 1, micro: 0 });
    run.forwardStage();
    expect(run.cursor).toEqual({ cycle: 1, stage: 1, micro: 1 });
    run.forwardStage();
    expect(run.cursor).toEqual({ cycle: 1, stage: 2, micro: 1 });
    run.backStage();
    expect(run.cursor).toEqual({ cycle: 1, stage: 1, micro: 1 });
    run.backMicro();
    run.backMicro();
    expect(run.cursor).toEqual({ cycle: 1, stage: 0, micro: 1 });
    run.forwardCycle();
    expect(run.cursor).toEqual({ cycle: 1, stage: 999, micro: 1 });
    run.forwardStage();
    expect(run.cursor).toEqual({ cycle: 2, stage: 0, micro: 1 });
    run.backStage();
    expect(run.cursor).toEqual({ cycle: 1, stage: 999, micro: 1 });
    run.forwardMicro();
    expect(run.cursor).toEqual({ cycle: 2, stage: 0, micro: 0 });
    run.backMicro();
    expect(run.cursor).toEqual({ cycle: 1, stage: 999, micro: 1 });
    run.moveTo({ cycle: 0, stage: 0, micro: 0 });
    expect(run.backMicro()).toBe(false);
    expect(run.backStage()).toBe(false);
  });

  test('a view holds every event up to the cursor', () => {
    const run = make();
    run.forwardCycle();
    run.moveTo({ cycle: 1, stage: 500, micro: 0 });
    expect(run.view().events).toHaveLength(1001);
    expect(run.view().events.at(-1)).toEqual({ stage: 'm501', micro: null });
  });
});
