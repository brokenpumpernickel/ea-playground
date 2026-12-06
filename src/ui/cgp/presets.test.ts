import { describe, expect, test } from 'vitest';
import { cgpAlgorithm, cgpDefaultParams, cgpFunctions, cgpShape, nodeAt, nodesInUse, runProgram, type CgpParams, type CgpSetup } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { createRun } from '../../run';
import { presetFromData, presets, type CgpPreset } from './presets';
import { createCgpSession } from './session.svelte';

/**
 * Every number a preset's text gives is measured here with the real engine: first the run with the preset's own seed,
 * then seeds 1 to 100. "Solved" means solved within 2000 generations.
 */
const preset = (id: string): CgpPreset => presets.find((p) => p.id === id)!;
const grows = preset('01-formula-grows');
const drift = preset('02-drift-accept-equal');
const strict = preset('03-drift-only-better');
const withXor = preset('04-parity-with-xor');
const withoutXor = preset('05-parity-without-xor');

/** Plays until solved or the limit, noting what happened on the way. */
const play = (p: { setup: CgpSetup; params: CgpParams }, seed: number) => {
  const run = createRun(cgpAlgorithm, { setup: p.setup, params: p.params, seed }, { eventCacheSize: 1 });
  const improvements: [number, number][] = [];
  const children: Record<string, number> = {};
  let replacedByEqual = 0;
  let solvedAt: number | null = null;
  let g = 0;
  while (g < p.params.stop.generationLimit && solvedAt === null) {
    g++;
    run.forwardCycle();
    for (const event of run.events(g)) {
      if (event.stage === 'evaluation') children[event.verdict] = (children[event.verdict] ?? 0) + 1;
      if (event.stage === 'selection' && event.reason === 'equal') replacedByEqual++;
      if (event.stage === 'selection' && event.reason === 'better') improvements.push([g, run.snapshot(g).state.parent.error]);
    }
    if (run.snapshot(g).state.parent.solved) solvedAt = g;
  }
  return { run, solvedAt, generations: g, improvements, children, replacedByEqual, start: run.snapshot(0).state.parent.error, end: run.snapshot(g).state.parent };
};
const solvedOf100 = (p: { setup: CgpSetup; params: CgpParams }) => {
  const at = Array.from({ length: 100 }, (_, k) => play(p, k + 1).solvedAt);
  return { at, solved: at.filter((g) => g !== null).length };
};
/** What the node at `address` gives in each case: the program of a one-output task, with its output moved there. */
const valuesAt = (setup: CgpSetup, genes: readonly number[], address: number) => {
  const shape = cgpShape(setup);
  return runProgram(shape, [...genes.slice(0, 3 * shape.nodes), address]).map((outputs) => outputs[0]!);
};
const mentions = (text: string, parts: string[]) => {
  for (const part of parts) expect(text, part).toContain(part);
};

describe('the preset files', () => {
  test('there are five, in the order of their names', () => {
    expect(presets.map((p) => p.id)).toEqual(['01-formula-grows', '02-drift-accept-equal', '03-drift-only-better', '04-parity-with-xor', '05-parity-without-xor']);
  });

  test('a file that is wrong is named with what is wrong in it', () => {
    const data = { v: 1, problem: 'cgp', name: 'n', lesson: 'l', lookFor: 'f', seed: 1, setup: grows.setup, params: grows.params };
    expect(() => presetFromData('x', { ...data, lesson: ' ' })).toThrow('Preset "x": "lesson" must be a non-empty text.');
    expect(() => presetFromData('x', { ...data, setup: { ...grows.setup, rows: 9 } })).toThrow('Rows must be a whole number from 1 to 5.');
    expect(() => presetFromData('x', { ...data, params: { ...grows.params, children: 0 } })).toThrow('Children must be a whole number from 1 to 8.');
    expect(() => presetFromData('x', { ...data, seed: -1 })).toThrow('The seed must be a whole number from 0 to 4294967295.');
    expect(() => presetFromData('x', { ...data, problem: 'tsp' })).toThrow('"problem" must be "cgp".');
  });

  test('the pairs differ in one setting only', () => {
    expect(strict).toMatchObject({ seed: drift.seed, setup: drift.setup, params: { ...drift.params, acceptEqual: false } });
    expect(drift.params.acceptEqual).toBe(true);
    expect(withoutXor).toMatchObject({ seed: withXor.seed, setup: { ...withXor.setup, xor: false }, params: withXor.params });
    expect(withXor.setup.xor).toBe(true);
  });

  test('every one is the default but for what its lesson needs', () => {
    for (const p of presets) {
      expect({ ...p.params, acceptEqual: true }).toEqual(cgpDefaultParams);
      expect([p.setup.rows, p.setup.cols]).toEqual([3, 6]);
    }
  });
});

describe('a formula is built piece by piece', () => {
  const r = play(grows, grows.seed);

  test('the run it shows', () => {
    expect(r.solvedAt).toBe(229);
    expect(r.start).toBeCloseTo(33.8, 1);
    expect(r.improvements.map(([g]) => g)).toEqual([1, 2, 131, 133, 166, 173, 229]);
    expect(r.children.silent).toBe(397);
    expect(Object.values(r.children).reduce((a, b) => a + b, 0)).toBe(916);
    mentions(grows.lookFor, ['33.8', 'seven steps', 'generations 1, 2, 131, 133, 166, 173 and 229', 'from generation 2 to 131', '397 of the 916 children']);
  });

  test('the program it ends with: 8 of 18 nodes, and n9 = x·(x + 1) used twice', () => {
    const shape = cgpShape(grows.setup);
    const genes = r.end.genes;
    const used = nodesInUse(shape, genes);
    expect(used.filter(Boolean)).toHaveLength(8);
    const address = 9;
    const readers = used.flatMap((u, node) => (u ? [nodeAt(shape, genes, node)].flatMap((n) => [n.a, n.b]) : [])).filter((a) => a === address);
    expect(readers).toHaveLength(2);
    // n9 gives x(x + 1) at every point
    valuesAt(grows.setup, genes, address).forEach((value, k) => expect(value).toBeCloseTo(shape.task.cases[k]![0]! * (shape.task.cases[k]![0]! + 1), 9));
    mentions(grows.lookFor, ['8 of the 18 nodes', 'n9, which is x × (x + 1)', 'used twice']);
  });

  test('other seeds', { timeout: 120_000 }, () => {
    expect(solvedOf100(grows).solved).toBe(78);
    mentions(grows.lookFor, ['78 of seeds 1 to 100']);
  });
});

describe('accepting equally good children', () => {
  const on = play(drift, drift.seed);
  const off = play(strict, strict.seed);

  test('with it: solved at 71, the parent replaced by an equal child in 54 generations', () => {
    expect(on.solvedAt).toBe(71);
    expect(on.replacedByEqual).toBe(54);
    mentions(drift.lookFor, ['generation 71', '54 of those 71 generations']);
  });

  test('without it: one wrong bit from generation 300 to the limit, after six replacements', () => {
    expect(off.solvedAt).toBeNull();
    expect(off.end.error).toBe(1);
    expect(off.improvements.map(([g]) => g).at(-1)).toBe(300);
    expect(off.improvements).toHaveLength(6);
    expect(off.replacedByEqual).toBe(0);
    mentions(strict.lookFor, ['1 wrong bit at generation 300', 'limit of 2000', 'only six times']);
  });

  test('other seeds: 86 against 14, and refusing is not always slower', { timeout: 120_000 }, () => {
    const A = solvedOf100(drift);
    const B = solvedOf100(strict);
    expect([A.solved, B.solved]).toEqual([86, 14]);
    expect(B.at.filter((g, k) => g !== null && (A.at[k] === null || g < A.at[k]!))).toHaveLength(8);
    mentions(drift.lookFor, ['86 of seeds 1 to 100', '14 with equals refused']);
    mentions(strict.lookFor, ['14 of seeds 1 to 100', '86 with equals accepted', '8 seeds']);
  });
});

describe('the gates on offer', () => {
  const xor = play(withXor, withXor.seed);
  const without = play(withoutXor, withoutXor.seed);

  test('with XOR: solved at 95, with a node that is always 0', () => {
    expect(xor.solvedAt).toBe(95);
    const shape = cgpShape(withXor.setup);
    expect(nodesInUse(shape, xor.end.genes).filter(Boolean)).toHaveLength(7);
    expect(nodesInUse(shape, xor.end.genes)[17 - 3]).toBe(true);
    expect(valuesAt(withXor.setup, xor.end.genes, 17)).toEqual(Array(8).fill(0));
    mentions(withXor.lookFor, ['generation 95', '7 nodes', 'n17 is always 0']);
  });

  test('without it: two wrong bits from generation 229 to the limit', () => {
    expect(without.solvedAt).toBeNull();
    expect(without.end.error).toBe(2);
    expect(without.improvements.map(([g]) => g).at(-1)).toBe(229);
    mentions(withoutXor.lookFor, ['2 wrong bits at generation 229', 'limit of 2000']);
  });

  test('other seeds: 100 against 24', { timeout: 120_000 }, () => {
    expect([solvedOf100(withXor).solved, solvedOf100(withoutXor).solved]).toEqual([100, 24]);
    mentions(withXor.lookFor, ['All of seeds 1 to 100', '24 without XOR']);
    mentions(withoutXor.lookFor, ['24 of seeds 1 to 100', 'all 100 with it']);
  });

  test('XOR takes three of the other gates: no circuit of two does it', () => {
    const gates = [cgpFunctions.and, cgpFunctions.or, cgpFunctions.nand, cgpFunctions.nor];
    const rows = [[0, 0], [0, 1], [1, 0], [1, 1]];
    const addNode = (signals: number[][]) => signals.flatMap((a) => signals.flatMap((b) => gates.map((g) => a.map((v, k) => g.apply(v, b[k]!)))));
    const inputs = [rows.map((r) => r[0]!), rows.map((r) => r[1]!)];
    const reach = (signals: number[][], nodes: number): boolean => signals.some((s) => s.join('') === '0110') || (nodes > 0 && addNode(signals).some((s) => reach([...signals, s], nodes - 1)));
    expect(reach(inputs, 2)).toBe(false);
    expect(reach(inputs, 3)).toBe(true);
    mentions(withoutXor.lookFor, ['at least three of the other gates']);
  });
});

describe('loading a preset', () => {
  test('a formula under the title is kept apart from its operators', () => {
    const session = createCgpSession({ scheduler: createFakeScheduler() });
    session.requestPreset(grows);
    session.confirmReset();
    expect(session.brand.subtitle).toBe('y = x⁴ + x³ + x² + x from + − × ÷');
  });

  test('asks first, then restarts with its setup, parameters and seed, and says whose it is', () => {
    const session = createCgpSession({ scheduler: createFakeScheduler() });
    session.stepGeneration();
    session.requestPreset(strict);
    expect(session.resetNotice).toContain(`Loading the preset “${strict.name}” restarts the run from generation 0`);
    session.confirmReset();
    expect(session.run.setup).toEqual(strict.setup);
    expect(session.run.parameters).toEqual(strict.params);
    expect(session.seed).toBe(strict.seed);
    expect(session.presetName).toBe(strict.name);
    // the preset's chip takes the task chip's room, so the task moves under the title
    expect(session.brand.chip).toBeUndefined();
    expect(session.brand.subtitle).toBe('Full adder · AND OR XOR NAND NOR');
    session.changeParameters({ ...strict.params, children: 5 });
    expect(session.brand.chip).toBe('Full adder');
    expect(session.brand.subtitle).toBe('Evolve a circuit · AND OR XOR NAND NOR');
  });
});
