import { describe, expect, test } from 'vitest';
import { cgpDefaultParams, cgpShape, nodesInUse, type CgpSetup } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { generationAt, labelledNodes, overTime } from './over-time-model';
import { createCgpSession } from './session.svelte';

const make = (setup: CgpSetup = { task: 'quartic', rows: 3, cols: 6, xor: true }) => createCgpSession({ scheduler: createFakeScheduler(), config: { setup, params: cgpDefaultParams, seed: 42 } });
const model = (s: ReturnType<typeof make>) => overTime(cgpShape(s.run.setup), s.run, s.atCycleEnd);

describe('the program over time', () => {
  test('at the start there is one generation and one frame', () => {
    const m = model(make());
    expect([m.known, m.shown, m.frames.map((f) => f.generation), m.errors.length]).toEqual([0, 0, [0], 1]);
    expect(m.span).toBe(60);
  });

  test('agrees with the snapshots: errors, nodes in use, genes changed, and a frame for every improvement', () => {
    const s = make();
    for (let g = 0; g < 229; g++) s.stepGeneration();
    const m = model(s);
    const shape = cgpShape(s.run.setup);
    const parents = Array.from({ length: 230 }, (_, g) => s.run.snapshot(g).state.parent);
    expect(m.known).toBe(229);
    expect(m.span).toBe(230);
    expect(m.errors).toEqual(parents.map((p) => p.error));
    expect(m.frames.map((f) => f.generation)).toEqual(parents.flatMap((p, g) => (g === 0 || p.error < parents[g - 1]!.error - 1e-9 ? [g] : [])));
    expect(m.frames.at(-1)!.error).toBe('0');
    // the runs of generations in which a node is in use
    for (let g = 0; g <= 229; g++) {
      const used = nodesInUse(shape, parents[g]!.genes);
      const inRuns = Array.from({ length: shape.nodes }, (_, node) => m.runs.some((r) => r.node === node && r.from <= g && g <= r.to));
      expect(inRuns, `generation ${g}`).toEqual(used);
    }
    // and the nodes whose genes differ from the parent a generation before
    for (let g = 1; g <= 229; g++) {
      const changed = Array.from({ length: shape.nodes }, (_, node) => [0, 1, 2].some((k) => parents[g]!.genes[3 * node + k] !== parents[g - 1]!.genes[3 * node + k]));
      const marked = Array.from({ length: shape.nodes }, (_, node) => m.changes.some((c) => c.node === node && c.generation === g));
      expect(marked, `generation ${g}`).toEqual(changed);
    }
    for (const c of m.changes) expect(c.used).toBe(nodesInUse(shape, parents[c.generation]!.genes)[c.node]);
  });

  test('a generation still being made is not given away', () => {
    const s = make();
    for (let g = 0; g < 5; g++) s.stepGeneration();
    s.stepMicro();
    expect(s.run.lastCycle).toBe(6);
    expect([model(s).known, model(s).shown]).toEqual([5, 5]);
    s.stepStage();
    s.stepStage();
    expect(model(s).known).toBe(5);
    s.stepStage();
    expect([model(s).known, model(s).shown]).toEqual([6, 6]);
  });

  test('looking back, the whole record stays and the marker moves', () => {
    const s = make();
    for (let g = 0; g < 70; g++) s.stepGeneration();
    s.scrubTo({ cycle: 10, stage: 0, micro: 2 });
    expect([model(s).known, model(s).shown]).toEqual([70, 9]);
    const m = model(s);
    expect(m.frames.filter((f) => f.current)).toHaveLength(1);
    expect(m.frames.find((f) => f.current)!.generation).toBe(2);
    // seed 42 improves in generations 1 and 2: looking at generation 1, the later frame is not the current one
    s.scrubTo({ cycle: 2, stage: 0, micro: 2 });
    expect(model(s).frames.map((f) => [f.generation, f.current])).toEqual([[0, false], [1, true], [2, false]]);
  });

  test('names the nodes in use by the generation on show, for those who cannot read the picture', () => {
    const s = make();
    for (let g = 0; g < 229; g++) s.stepGeneration();
    const shape = cgpShape(s.run.setup);
    for (const g of [0, 50, 229]) {
      s.scrubTo({ cycle: g, stage: s.run.layout(g).length - 1, micro: s.run.layout(g).at(-1)!.micros });
      const used = nodesInUse(shape, s.run.snapshot(g).state.parent.genes);
      expect(model(s).shownNodes).toEqual(used.flatMap((u, node) => (u ? [`n${node + 2}`] : [])));
    }
    expect(model(s).shownNodes).toContain('n16');
  });

  test('the error scale is a square root, from the first error down to zero', () => {
    const m = model(make());
    expect(m.height(m.errors[0]!)).toBe(1);
    expect(m.height(0)).toBe(0);
    expect(m.height(m.errors[0]! / 4)).toBeCloseTo(0.5, 12);
  });

  test('a point on the plot gives its generation', () => {
    expect(generationAt(0, 40, 10, 5)).toBe(0);
    expect(generationAt(40, 40, 10, 5)).toBe(0);
    expect(generationAt(40 + 31, 40, 10, 99)).toBe(3);
    expect(generationAt(5000, 40, 10, 5)).toBe(5);
  });

  test('node labels never crowd: one for each so many rows', () => {
    const named = (nodes: number) => labelledNodes(nodes, 112).map((l) => l.node);
    expect(named(18)).toEqual([0, 3, 6, 9, 12, 15]);
    expect(named(2)).toEqual([0, 1]);
    // the eighth name of 50 rows would fall below the picture
    expect(named(50)).toEqual([0, 8, 16, 24, 32, 40]);
    for (const nodes of [1, 2, 5, 18, 21, 50]) {
      const ys = labelledNodes(nodes, 118).map((l) => l.y);
      expect(ys.at(-1)).toBeLessThanOrEqual(118);
      ys.slice(1).forEach((y, k) => expect(y - ys[k]!).toBeGreaterThanOrEqual(16 - 1e-9));
    }
  });

  test('two thousand generations are quick to draw', () => {
    const s = make({ task: 'sextic', rows: 5, cols: 10, xor: true });
    for (let g = 0; g < 2000; g++) s.run.forwardCycle();
    const started = performance.now();
    const first = model(s);
    const second = model(s);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(second.errors).toEqual(first.errors);
    expect(first.known).toBe(2000);
  });
});
