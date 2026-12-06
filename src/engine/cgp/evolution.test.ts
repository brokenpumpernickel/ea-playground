import { describe, expect, test } from 'vitest';
import { createPlayback, createRun, type Rng } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { createRng } from '../../run/rng';
import { cgpAlgorithm, cgpDefaultParams, cgpDefaultSeed, cgpDefaultSetup, sameProgram, validateCgpParams, type CgpEvent, type CgpIndividual, type CgpParams, type CgpState } from './evolution';
import { cgpShape, nodesInUse, scoreProgram, validValues, type CgpSetup } from './program';

/** A generator that gives these numbers in order and fails when asked for one more. */
const scripted = (...values: number[]): Rng & { left(): number } => {
  const queue = [...values];
  return {
    left: () => queue.length,
    next() {
      const value = queue.shift();
      if (value === undefined) throw new Error('more random numbers were drawn than the test scripted');
      return value;
    },
  };
};

// a half adder on one node: genes are [function, a, b, sum, carry]; AND OR XOR NAND NOR; addresses 0 = a, 1 = b, 2 = the node
const one: CgpSetup = { task: 'half-adder', rows: 1, cols: 1, xor: true };
const params = (over: Partial<CgpParams> = {}): CgpParams => ({ ...cgpDefaultParams, children: 2, ...over });
const parentState = (genes: number[]): CgpState => {
  const score = scoreProgram(cgpShape(one), genes);
  return { generation: 0, parent: { id: 1, genes, error: score.error, fitness: score.fitness, solved: score.solved }, nextId: 2, evaluations: 1, lastImprovement: 0 };
};
/** The draws that mutate exactly these genes (0-based) to these values, with p = 0.5. */
const drawsFor = (genes: number[], changes: Record<number, number>): number[] => {
  const shape = cgpShape(one);
  return genes.flatMap((current, gene) => {
    const to = changes[gene];
    if (to === undefined) return [0.9];
    const k = validValues(shape, gene);
    const index = to > current ? to - 1 : to;
    return [0.1, (index + 0.5) / (k - 1)];
  });
};
const half: CgpParams = params({ mutation: { enabled: true, probability: 0.5 } });
const of = <S extends CgpEvent['stage']>(events: readonly CgpEvent[], stage: S) => events.filter((e): e is Extract<CgpEvent, { stage: S }> => e.stage === stage);

describe('the random start', () => {
  test('one draw per gene, in gene order, picks among the values the gene may take', () => {
    const rng = scripted(0.99, 0.0, 0.75, 0.5, 0.99);
    const { state, events } = cgpAlgorithm.start(one, rng);
    // function: 5 values; a and b: 2 (the inputs); the outputs: 3 (inputs and the node)
    expect(state.parent.genes).toEqual([4, 0, 1, 1, 2]);
    expect(state).toMatchObject({ generation: 0, nextId: 2, evaluations: 1, lastImprovement: 0 });
    expect(events).toEqual([{ stage: 'setup', individual: state.parent, draws: [0.99, 0.0, 0.75, 0.5, 0.99] }]);
    expect(rng.left()).toBe(0);
    expect(state.parent).toMatchObject({ id: 1, ...scoreProgramOf([4, 0, 1, 1, 2]) });
  });
});

function scoreProgramOf(genes: number[]) {
  const { error, fitness, solved } = scoreProgram(cgpShape(one), genes);
  return { error, fitness, solved };
}

describe('mutation', () => {
  // XOR(a, b) as sum and a as carry: one wrong bit
  const genes = [2, 0, 1, 2, 0];

  test('each gene draws once, and a gene that mutates draws once more for a different value', () => {
    const rng = scripted(...drawsFor(genes, { 0: 0, 3: 1 }), ...drawsFor(genes, {}));
    const { events } = cgpAlgorithm.step(parentState(genes), one, half, rng);
    const [first, second] = of(events, 'mutation');
    expect(first).toMatchObject({ child: 1, id: 2, decision: 'mutated', threshold: 0.5, before: genes, after: [0, 0, 1, 1, 0] });
    expect(first!.changes.map((c) => [c.gene, c.from, c.to])).toEqual([[0, 2, 0], [3, 2, 1]]);
    expect(first!.changes[0]!.u).toBe(0.1);
    expect(first!.draws).toEqual([0.1, 0.9, 0.9, 0.1, 0.9]);
    expect(second).toMatchObject({ child: 2, id: 3, decision: 'unchanged', after: genes, changes: [] });
    expect(rng.left()).toBe(0);
  });

  test('a new value is never the old one', () => {
    for (const r of [0, 0.249, 0.25, 0.5, 0.75, 0.999]) {
      const { events } = cgpAlgorithm.step(parentState(genes), one, params({ children: 1, mutation: { enabled: true, probability: 0.5 } }), scripted(0.1, r, 0.9, 0.9, 0.9, 0.9));
      expect(of(events, 'mutation')[0]!.after[0]).not.toBe(2);
    }
    const values = [0, 0.25, 0.5, 0.75].map((r) => of(cgpAlgorithm.step(parentState(genes), one, params({ children: 1 }), scripted(0.01, r, 0.9, 0.9, 0.9, 0.9)).events, 'mutation')[0]!.after[0]);
    expect(values).toEqual([0, 1, 3, 4]);
  });

  test('switched off, the children are copies and nothing is drawn', () => {
    const rng = scripted(0.7); // only the tie between the two equal children
    const { events, state } = cgpAlgorithm.step(parentState(genes), one, params({ mutation: { enabled: false, probability: 0.5 } }), rng);
    for (const event of of(events, 'mutation')) {
      expect(event).toMatchObject({ decision: 'bypassed', before: genes, after: genes, changes: [] });
      expect(event.draws).toBeUndefined();
    }
    expect(rng.left()).toBe(0);
    expect(state.parent.genes).toEqual(genes);
  });

  test('a copy does not share the parent\'s genes', () => {
    const state = parentState(genes);
    const { events } = cgpAlgorithm.step(state, one, params({ mutation: { enabled: false, probability: 0 } }), scripted(0));
    expect(of(events, 'mutation')[0]!.after).not.toBe(state.parent.genes);
  });
});

describe('evaluation and selection', () => {
  // XOR(a, b) as sum and a as carry: one wrong bit (the carry at a = 1, b = 0)
  const genes = [2, 0, 1, 2, 0];
  const run = (first: Record<number, number>, second: Record<number, number>, tie: number[] = [], over: Partial<CgpParams> = {}) =>
    cgpAlgorithm.step(parentState(genes), one, { ...half, ...over }, scripted(...drawsFor(genes, first), ...drawsFor(genes, second), ...tie));

  test('a child is scored and compared with the parent', () => {
    const { events } = run({ 4: 1 }, { 0: 0 });
    expect(of(events, 'evaluation').map((e) => [e.child, e.individual.id, e.individual.error, e.verdict])).toEqual([
      [1, 2, 1, 'equal'], // carry = b: still one wrong bit, a different program
      [2, 3, 4, 'worse'], // AND as the sum: three more wrong bits
    ]);
  });

  test('a better child takes the parent\'s place', () => {
    // parent: sum = a, carry = AND(a, b): two wrong bits. Child 1: XOR node, sum from it, carry = a: one wrong bit
    const weak = [0, 0, 1, 0, 2];
    const step = cgpAlgorithm.step(parentState(weak), one, half, scripted(...drawsFor(weak, { 0: 2, 3: 2, 4: 0 }), ...drawsFor(weak, {})));
    const [selection] = of(step.events, 'selection');
    expect(selection).toMatchObject({ best: [1], chosen: 1, accepted: true, reason: 'better', previousId: 1, parentId: 2 });
    expect(selection!.draw).toBeUndefined();
    expect(step.state.parent.genes).toEqual([2, 0, 1, 2, 0]);
    expect(step.state).toMatchObject({ generation: 1, lastImprovement: 1, evaluations: 3, nextId: 4 });
  });

  test('an equally good child takes the parent\'s place only when that is accepted', () => {
    const accepted = run({ 4: 1 }, { 0: 0 });
    expect(of(accepted.events, 'selection')[0]).toMatchObject({ chosen: 1, accepted: true, reason: 'equal', parentId: 2 });
    expect(accepted.state.parent.genes).toEqual([2, 0, 1, 2, 1]);
    expect(accepted.state.lastImprovement).toBe(0);
    const refused = run({ 4: 1 }, { 0: 0 }, [], { acceptEqual: false });
    expect(of(refused.events, 'selection')[0]).toMatchObject({ chosen: 1, accepted: false, reason: 'equal-refused', parentId: 1 });
    expect(refused.state.parent.genes).toEqual(genes);
    expect(refused.state.parent.id).toBe(1);
  });

  test('worse children leave the parent where it is', () => {
    const { events, state } = run({ 0: 0 }, { 3: 0, 4: 2 });
    expect(of(events, 'selection')[0]).toMatchObject({ accepted: false, reason: 'worse', parentId: 1, previousId: 1 });
    expect(state.parent.genes).toEqual(genes);
  });

  test('a tie among the best children is broken by one draw', () => {
    for (const [draw, chosen] of [[0, 1], [0.49, 1], [0.5, 2], [0.99, 2]] as const) {
      const { events } = run({ 4: 1 }, {}, [draw]);
      expect(of(events, 'selection')[0]).toMatchObject({ best: [1, 2], draw, chosen });
    }
  });

  test('a change to unused genes only is the same program', () => {
    // the node is not in use: both outputs come from inputs
    const idle = [0, 0, 1, 0, 1];
    const step = cgpAlgorithm.step(parentState(idle), one, half, scripted(...drawsFor(idle, { 0: 4, 2: 0 }), ...drawsFor(idle, { 3: 2 })));
    expect(of(step.events, 'evaluation')[0]).toMatchObject({ verdict: 'silent' });
    expect(of(step.events, 'evaluation')[1]!.verdict).not.toBe('silent');
    const shape = cgpShape(one);
    expect(sameProgram(shape, idle, [4, 0, 0, 0, 1])).toBe(true);
    expect(sameProgram(shape, idle, [0, 0, 1, 0, 2])).toBe(false);
    // a node in use whose genes change is another program, even if it computes the same
    expect(sameProgram(shape, [0, 0, 1, 2, 2], [0, 1, 0, 2, 2])).toBe(false);
    // each of the node's three genes counts by itself
    for (const other of [[1, 0, 1, 2, 2], [0, 1, 1, 2, 2], [0, 0, 0, 2, 2]]) expect(sameProgram(shape, [0, 0, 1, 2, 2], other)).toBe(false);
  });
});

describe('a whole run', () => {
  const setup = cgpDefaultSetup;
  const make = (seed = cgpDefaultSeed, p: CgpParams = cgpDefaultParams, s: CgpSetup = setup) => createRun(cgpAlgorithm, { setup: s, params: p, seed });

  test('the defaults: the quartic on 3 × 6 nodes, 4 children, mutation 0.05, accepting equals, 2000 generations, seed 42', () => {
    expect(cgpDefaultSetup).toEqual({ task: 'quartic', rows: 3, cols: 6, xor: true });
    expect(cgpDefaultParams).toEqual({ children: 4, mutation: { enabled: true, probability: 0.05 }, acceptEqual: true, stop: { generationLimit: 2000 } });
    expect(cgpDefaultSeed).toBe(42);
  });

  test('stages and micro-steps: one per child in mutation and evaluation, one in selection', () => {
    const run = make();
    run.forwardCycle();
    expect(run.layout(0)).toEqual([{ stage: 'setup', micros: 0 }]);
    expect(run.layout(1)).toEqual([
      { stage: 'mutation', micros: 4 },
      { stage: 'evaluation', micros: 4 },
      { stage: 'selection', micros: 1 },
    ]);
  });

  test('the events replay to the states, and the parent never gets worse', () => {
    const run = make();
    for (let g = 1; g <= 300; g++) {
      run.forwardCycle();
      const before = run.snapshot(g - 1).state;
      const after = run.snapshot(g).state;
      const events = run.events(g);
      const children = of(events, 'mutation').map((m) => {
        expect(m.before).toEqual(before.parent.genes);
        const genes = [...m.before];
        for (const change of m.changes) genes[change.gene] = change.to;
        expect(genes).toEqual(m.after);
        return m;
      });
      const scored = of(events, 'evaluation');
      scored.forEach((e, k) => expect(e.individual.genes).toEqual(children[k]!.after));
      const [selection] = of(events, 'selection');
      expect(after.parent).toEqual(selection!.accepted ? scored[selection!.chosen - 1]!.individual : before.parent);
      expect(after.parent.id).toBe(selection!.parentId);
      expect(after.parent.error).toBeLessThan(before.parent.error + 1e-9);
      expect(after.evaluations).toBe(before.evaluations + 4);
    }
  });

  test('seed 42 solves the quartic in generation 229, as the mock did', () => {
    const run = make();
    while (!run.snapshot(run.lastCycle).stops.includes('solved') && run.lastCycle < 2000) run.forwardCycle();
    expect(run.lastCycle).toBe(229);
    const { parent } = run.snapshot(229).state;
    expect(parent.error).toBeLessThan(1e-9);
    expect(nodesInUse(cgpShape(setup), parent.genes).filter(Boolean)).toHaveLength(8);
    expect(run.snapshot(228).stops).toEqual([]);
  });

  test('stops are reported, not enforced', () => {
    const run = make(cgpDefaultSeed, { ...cgpDefaultParams, stop: { generationLimit: 3 } });
    for (let g = 1; g <= 4; g++) run.forwardCycle();
    expect(run.snapshot(2).stops).toEqual([]);
    expect(run.snapshot(3).stops).toEqual(['generation-limit']);
    expect(run.snapshot(4).stops).toEqual(['generation-limit']);
  });

  test('micro-steps, stages, generations and every playback tier make the same run', () => {
    const genesAt = (run: ReturnType<typeof make>) => Array.from({ length: 31 }, (_, g) => run.snapshot(g).state.parent.genes);
    const byCycle = make(7);
    for (let g = 1; g <= 30; g++) byCycle.forwardCycle();
    const byStage = make(7);
    while (byStage.lastCycle < 30) byStage.forwardStage();
    const byMicro = make(7);
    while (byMicro.lastCycle < 30) byMicro.forwardMicro();
    expect(genesAt(byStage)).toEqual(genesAt(byCycle));
    expect(genesAt(byMicro)).toEqual(genesAt(byCycle));
    for (let slider = 0; slider < 4; slider++) {
      const run = make(7);
      const scheduler = createFakeScheduler();
      const playback = createPlayback(run, { scheduler });
      playback.setSlider(slider);
      playback.play();
      let ticks = 0;
      while (run.lastCycle < 30 && scheduler.fire() && ticks < 2000) ticks++;
      expect(run.lastCycle, `tier ${slider}`).toBeGreaterThanOrEqual(30);
      expect(genesAt(run), `tier ${slider}`).toEqual(genesAt(byCycle));
    }
  });

  test('parameters wait for the next generation', () => {
    const run = make();
    run.forwardCycle();
    run.setParameters({ ...cgpDefaultParams, children: 6 });
    expect(run.layout(1)[0]!.micros).toBe(4);
    run.forwardCycle();
    expect(run.layout(2)[0]!.micros).toBe(6);
    expect(run.snapshot(2).state.evaluations).toBe(1 + 4 + 6);
  });

  test('a seed gives the same events again, also when they are regenerated', () => {
    const run = createRun(cgpAlgorithm, { setup, params: cgpDefaultParams, seed: 5 }, { eventCacheSize: 1 });
    run.forwardCycle();
    const first = run.events(1);
    run.forwardCycle();
    expect(run.events(1)).toEqual(first);
    expect(run.events(1)).not.toBe(first);
  });

  test('every seeded genotype is a valid one, on every grid', () => {
    for (const [rows, cols] of [[1, 1], [1, 10], [5, 1], [5, 10]] as const) {
      const shape = cgpShape({ task: 'full-adder', rows, cols, xor: false });
      const run = make(rows * 100 + cols, { ...cgpDefaultParams, mutation: { enabled: true, probability: 1 } }, { task: 'full-adder', rows, cols, xor: false });
      for (let g = 0; g < 20; g++) run.forwardCycle();
      const parent: CgpIndividual = run.snapshot(20).state.parent;
      expect(parent.genes.every((v, gene) => v >= 0 && v < validValues(shape, gene))).toBe(true);
    }
  });

  test('setup differences are named', () => {
    expect(cgpAlgorithm.setupDifferences(setup, { ...setup })).toEqual([]);
    expect(cgpAlgorithm.setupDifferences(setup, { task: 'parity', rows: 2, cols: 4, xor: false })).toEqual(['task', 'rows', 'columns', 'XOR']);
  });

  test('createRng is the generator in use', () => {
    const rng = createRng(cgpDefaultSeed);
    const first = Math.floor(rng.next() * 4);
    expect(make().snapshot(0).state.parent.genes[0]).toBe(first);
  });
});

describe('the parameters', () => {
  test('good parameters have nothing to say', () => {
    expect(validateCgpParams(cgpDefaultParams)).toEqual([]);
    expect(validateCgpParams({ children: 1, mutation: { enabled: false, probability: 0 }, acceptEqual: false, stop: { generationLimit: 1 } })).toEqual([]);
  });

  test('every problem is named', () => {
    expect(validateCgpParams({ children: 9, mutation: { enabled: 'yes', probability: 2 }, acceptEqual: 1, stop: { generationLimit: 0 } })).toEqual([
      'Children must be a whole number from 1 to 8.',
      'Mutation on/off must be true or false.',
      'The mutation probability must be a number from 0 to 1.',
      '"Accept equally good children" must be true or false.',
      'The generation limit must be a whole number of at least 1.',
    ]);
    expect(validateCgpParams(undefined)).toEqual(['The parameters must be an object.']);
    expect(validateCgpParams({ ...cgpDefaultParams, elites: 1 })).toEqual(['The parameters have an unknown key "elites".']);
    expect(validateCgpParams({ ...cgpDefaultParams, mutation: undefined })).toEqual(['Mutation must be an object with "enabled" and "probability".']);
  });

  test('a limit above the supported one is warned about, not refused', () => {
    expect(cgpAlgorithm.warnings(cgpDefaultSetup, cgpDefaultParams)).toEqual([]);
    expect(cgpAlgorithm.warnings(cgpDefaultSetup, { ...cgpDefaultParams, stop: { generationLimit: 5000 } })).toHaveLength(1);
  });
});
