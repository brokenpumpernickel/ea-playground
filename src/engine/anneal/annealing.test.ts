import { describe, expect, it } from 'vitest';
import { createRun } from '../../run';
import type { Rng } from '../../run/rng';
import {
  annealAlgorithm,
  annealDefaults,
  blockTemperature,
  replayBlock,
  validateAnnealParams,
  walkerOf,
  type AnnealEvent,
  type AnnealParams,
  type AnnealSetup,
} from './annealing';

/** A generator that hands out these numbers and fails when asked for more. */
const scripted = (...values: number[]): Rng & { left: () => number } => ({
  next() {
    const value = values.shift();
    if (value === undefined) throw new Error('drew more numbers than expected');
    return value;
  },
  left: () => values.length,
});
/** The two draws of a normal step of exactly z = 1 and z = −1 (Box–Muller: √(−2 ln(1 − u1))·cos 2πu2). */
const up = [1 - Math.exp(-0.5), 0];
const down = [1 - Math.exp(-0.5), 0.5];

const peaks: AnnealSetup = { problem: 'landscape', function: 'two-peaks' };
const circle5: AnnealSetup = { problem: 'tsp', map: { instance: 'circle', n: 5, seed: 1 } };
const berlin: AnnealSetup = { problem: 'tsp', map: { instance: 'berlin52', n: 10, seed: 1 } };

const params = (setup: AnnealSetup, over: Partial<AnnealParams> = {}): AnnealParams => ({ ...annealDefaults(setup).params, ...over });
const one = (setup: AnnealSetup, over: Partial<AnnealParams> = {}) => params(setup, { movesPerBlock: 1, ...over });
const phases = (events: readonly AnnealEvent[]) => events.map((e) => ('phase' in e ? e.phase : 'setup'));
const phase = <P extends string>(events: readonly AnnealEvent[], name: P) => events.filter((e) => 'phase' in e && e.phase === name) as Extract<AnnealEvent, { phase: P }>[];

describe('a walker on a landscape', () => {
  const start = () => annealAlgorithm.start(peaks, scripted(0.5, 0.5));

  it('starts at a random place, x drawn first', () => {
    const { state, events } = annealAlgorithm.start(peaks, scripted(0.5, 0.75));
    expect(state.solution).toEqual({ kind: 'place', at: [0, 2.5] });
    expect(state.moves).toBe(0);
    expect(state.temperature).toBeNull();
    expect(phases(events)).toEqual(['setup']);
  });

  it('proposes a normal step, compares f, gives Metropolis its chance and takes the move when u < p', () => {
    const rng = scripted(...up, ...down, 0.5);
    const { state, events } = annealAlgorithm.step(start().state, peaks, one(peaks), rng);
    expect(rng.left()).toBe(0);
    expect(phases(events)).toEqual(['propose', 'judge', 'apply']);
    expect(events[0]).toMatchObject({ stage: 'm1', phase: 'propose', move: 1, number: 1, temperature: 0.3, proposal: { kind: 'place', from: [0, 0], to: [1, -1] } });
    const judge = phase(events, 'judge')[0]!;
    expect(judge.before).toBeCloseTo(0.12577, 4);
    expect(judge.after).toBeCloseTo(0.09794, 4);
    expect(judge.delta).toBeCloseTo(0.02783, 4);
    expect(judge.p).toBeCloseTo(0.9114, 3);
    expect(judge).toMatchObject({ u: 0.5, passed: true });
    expect(phase(events, 'apply')[0]!.outcome).toBe('worse');
    expect(state.solution).toEqual({ kind: 'place', at: [1, -1] });
    expect(state.value).toBeCloseTo(0.09794, 4);
    expect(state.tally).toEqual({ better: 0, equal: 0, worse: 1, refused: 0, stats: 0 });
    expect(state.visited).toEqual([[1, -1]]);
    expect(state).toMatchObject({ block: 1, moves: 1, temperature: 0.3 });
    // the best so far is still the starting place
    expect(state.best).toMatchObject({ move: 0, solution: { kind: 'place', at: [0, 0] } });
  });

  it('stays where it is when u ≥ p', () => {
    const { state, events } = annealAlgorithm.step(start().state, peaks, one(peaks), scripted(...up, ...down, 0.95));
    expect(phase(events, 'judge')[0]).toMatchObject({ u: 0.95, passed: false });
    expect(phase(events, 'apply')[0]!.outcome).toBe('refused');
    expect(state.solution).toEqual({ kind: 'place', at: [0, 0] });
    expect(state.tally.refused).toBe(1);
    expect(state.visited).toEqual([]);
    expect(state.moves).toBe(1);
  });

  it('draws no number for a better move, which is certain', () => {
    const rng = scripted(...down, ...down);
    const { state, events } = annealAlgorithm.step(start().state, peaks, one(peaks), rng);
    expect(phase(events, 'judge')[0]).toMatchObject({ p: 1, u: null, passed: true });
    expect(phase(events, 'apply')[0]!.outcome).toBe('better');
    expect(state.best).toMatchObject({ move: 1, solution: { kind: 'place', at: [-1, -1] } });
  });

  it('keeps a step that would leave the picture on its edge', () => {
    const corner = annealAlgorithm.start(peaks, scripted(0.999, 0.001)).state;
    const { events } = annealAlgorithm.step(corner, peaks, one(peaks, { step: 100 }), scripted(...up, ...down, 0.5));
    expect(phase(events, 'propose')[0]!.proposal).toMatchObject({ to: [5, -5] });
  });

  it('judges a minimised function by how much it rises', () => {
    const setup: AnnealSetup = { problem: 'landscape', function: 'himmelblau' };
    const from = annealAlgorithm.start(setup, scripted(0.5, 0.5)).state;
    expect(from.value).toBe(170);
    const { events } = annealAlgorithm.step(from, setup, one(setup, { step: 1 }), scripted(...up, ...up));
    const judge = phase(events, 'judge')[0]!;
    expect(judge.after).toBe(106); // (1 + 1 − 11)² + (1 + 1 − 7)²
    expect(judge).toMatchObject({ delta: -64, p: 1 });
  });
});

describe('a tour', () => {
  const identity = () => annealAlgorithm.start(circle5, scripted(0.99, 0.99, 0.99, 0.99)).state;

  it('starts from a shuffled tour', () => {
    expect(identity().solution).toEqual({ kind: 'tour', tour: [0, 1, 2, 3, 4] });
    expect(identity().value).toBeCloseTo(587.785, 3); // five sides of 117.557
    const other = annealAlgorithm.start(circle5, scripted(0, 0, 0, 0)).state.solution;
    expect(other).toEqual({ kind: 'tour', tour: [1, 2, 3, 4, 0] });
  });

  it("makes the genetic algorithm's three moves", () => {
    const moved = (tourMove: 'inversion' | 'swap' | 'insertion') => {
      // r1 = 0.3 gives i = 1; r2 = 0.5 gives the third of the other positions, j = 3
      const { events } = annealAlgorithm.step(identity(), circle5, one(circle5, { tourMove, rule: 'greedy' }), scripted(0.3, 0.5));
      const proposal = phase(events, 'propose')[0]!.proposal;
      expect(proposal).toMatchObject({ kind: 'tour', move: tourMove, first: 1, second: 3 });
      const taken = annealAlgorithm.step(identity(), circle5, one(circle5, { tourMove, rule: 'fixed', cooling: { ...annealDefaults(circle5).params.cooling, fixed: { curve: 'constant', start: 1, end: 1 } } }), scripted(0.3, 0.5)).state;
      return taken.solution.kind === 'tour' ? taken.solution.tour : [];
    };
    expect(moved('inversion')).toEqual([0, 3, 2, 1, 4]);
    expect(moved('swap')).toEqual([0, 3, 2, 1, 4]);
    expect(moved('insertion')).toEqual([0, 2, 3, 1, 4]);
  });

  const constant = (start: number) => ({ ...annealDefaults(circle5).params.cooling, fixed: { curve: 'constant' as const, start, end: start } });

  it('calls a move that gives the same route equal: Metropolis takes it, and it is no new best', () => {
    // r1 = 0 gives i = 0 and r2 = 0.99 the last position: the whole tour is turned round
    const { events, state } = annealAlgorithm.step(identity(), circle5, one(circle5), scripted(0, 0.99));
    expect(phase(events, 'judge')[0]).toMatchObject({ delta: 0, p: 1, u: null });
    expect(phase(events, 'apply')[0]!.outcome).toBe('equal');
    expect(state.solution).toEqual({ kind: 'tour', tour: [4, 3, 2, 1, 0] });
    expect(state.tally.equal).toBe(1);
    expect(state.best).toMatchObject({ move: 0, solution: { tour: [0, 1, 2, 3, 4] } });
  });

  it("refuses a move whose draw equals its chance (it passes only when u < p)", () => {
    const half = one(circle5, { rule: 'fixed', cooling: constant(0.5) });
    expect(phase(annealAlgorithm.step(identity(), circle5, half, scripted(0.3, 0.5, 0.5)).events, 'judge')[0]).toMatchObject({ u: 0.5, passed: false });
    expect(phase(annealAlgorithm.step(identity(), circle5, half, scripted(0.3, 0.5, 0.4999)).events, 'judge')[0]).toMatchObject({ u: 0.4999, passed: true });
  });

  it('applying a move a second time makes it again', () => {
    const walk = walkerOf(circle5).open(identity().solution);
    const swap = { kind: 'tour', move: 'swap', first: 1, second: 3 } as const;
    walk.compare(swap);
    walk.apply(swap);
    walk.apply(swap);
    expect(walk.solution()).toEqual({ kind: 'tour', tour: [0, 1, 2, 3, 4] });
  });

  it('compares the lengths of the whole tour', () => {
    const { events, state } = annealAlgorithm.step(identity(), circle5, one(circle5, { rule: 'greedy' }), scripted(0.3, 0.5));
    const judge = phase(events, 'judge')[0]!;
    expect(judge.delta).toBeCloseTo(145.309, 3); // two sides become two diagonals
    expect(judge).toMatchObject({ p: 0, u: null, passed: false });
    expect(state.value).toBeCloseTo(587.785, 3);
  });
});

describe('a run', () => {
  const run = (setup: AnnealSetup, over: Partial<AnnealParams> = {}, seed = 5) => createRun(annealAlgorithm, { setup, params: params(setup, over), seed });

  it('makes a block of moves per cycle: one stage per move, its phases the micro-steps', () => {
    const r = run(peaks, { movesPerBlock: 3 });
    r.forwardCycle();
    expect(r.layout(1)).toEqual([
      { stage: 'm1', micros: 2 },
      { stage: 'm2', micros: 2 },
      { stage: 'm3', micros: 2 },
    ]);
    r.moveTo({ cycle: 1, stage: 0, micro: 0 });
    expect(phases(r.view().events)).toEqual(['propose']);
    r.forwardMicro();
    expect(phases(r.view().events)).toEqual(['propose', 'judge']);
    r.forwardMicro();
    expect(phases(r.view().events)).toEqual(['propose', 'judge', 'apply']);
    r.forwardMicro();
    expect(phases(r.view().events)).toEqual(['propose', 'judge', 'apply', 'propose']);
  });

  it('numbers moves through the run and cools block by block', () => {
    const r = run(peaks, { movesPerBlock: 4, stop: { generationLimit: 3 } });
    for (let k = 0; k < 4; k++) r.forwardCycle();
    const proposes = phase(r.events(2), 'propose');
    expect(proposes.map((e) => e.number)).toEqual([5, 6, 7, 8]);
    expect(proposes.map((e) => e.move)).toEqual([1, 2, 3, 4]);
    const used = [1, 2, 3, 4].map((k) => r.snapshot(k).state.temperature);
    expect(used[0]).toBe(0.3);
    expect(used[1]).toBeCloseTo(Math.sqrt(0.003), 10);
    expect(used[2]).toBeCloseTo(0.01, 10);
    expect(used[3]).toBeCloseTo(0.01, 10);
    expect(proposes.every((e) => e.temperature === used[1])).toBe(true);
    expect(blockTemperature(r.parameters, 2)).toBe(used[1]);
    expect(r.snapshot(4).state.moves).toBe(16);
    expect(r.snapshot(2).stops).toEqual([]);
    expect(r.snapshot(3).stops).toEqual(['generation-limit']);
  });

  it('has no temperature under only-better, and never takes a worse move', () => {
    const r = run(peaks, { rule: 'greedy' });
    for (let k = 0; k < 20; k++) r.forwardCycle();
    for (let k = 1; k <= 20; k++) {
      expect(r.snapshot(k).state.temperature).toBeNull();
      expect(r.snapshot(k).state.tally.worse).toBe(0);
      expect(r.snapshot(k).state.value).toBeGreaterThanOrEqual(r.snapshot(k - 1).state.value);
    }
  });

  it('draws a number exactly when the chance is neither 0 nor 1', () => {
    const r = run(berlin, { movesPerBlock: 500 });
    r.forwardCycle();
    const judged = phase(r.events(1), 'judge');
    expect(judged.every((e) => (e.u === null) === (e.p === 0 || e.p === 1))).toBe(true);
    expect(judged.some((e) => e.u !== null)).toBe(true);
    expect(judged.every((e) => e.passed === (e.p === 1 || (e.u !== null && e.u < e.p)))).toBe(true);
  });

  it('is the same run for the same seed, and old events are made again exactly', () => {
    const a = run(berlin, { movesPerBlock: 50 });
    const b = run(berlin, { movesPerBlock: 50 });
    for (let k = 0; k < 8; k++) a.forwardCycle();
    b.forwardCycle();
    const first = b.events(1);
    for (let k = 1; k < 8; k++) b.forwardCycle();
    expect(b.snapshot(8).state).toEqual(a.snapshot(8).state);
    expect(a.events(1)).toEqual(first); // regenerated from the snapshot: block 1 left the cache long ago
  });

  it('replaying a block gives its end state, and part of a block the state at that point', () => {
    for (const setup of [peaks, berlin]) {
      const r = run(setup, { movesPerBlock: 40 });
      for (let k = 0; k < 5; k++) r.forwardCycle();
      for (let k = 1; k <= 5; k++) {
        const end = r.snapshot(k).state;
        const replayed = replayBlock(setup, r.snapshot(k - 1).state, r.events(k));
        expect(replayed.solution).toEqual(end.solution);
        expect(replayed.value).toBeCloseTo(end.value, 8);
        expect(replayed.tally).toEqual(end.tally);
        expect(replayed.best).toEqual(end.best);
        expect(replayed.moves).toBe(end.moves);
        expect(replayed.visited).toEqual(end.visited);
      }
    }
  });

  it('shows a move not yet applied as not yet made', () => {
    const before = annealAlgorithm.start(peaks, scripted(0.5, 0.5)).state;
    const { events } = annealAlgorithm.step(before, peaks, one(peaks), scripted(...up, ...down, 0.5));
    const proposed = replayBlock(peaks, before, events.slice(0, 2));
    expect(proposed.solution).toEqual({ kind: 'place', at: [0, 0] });
    expect(proposed.moves).toBe(0);
    expect(proposed.last).toMatchObject({ propose: { move: 1 }, judge: { passed: true } });
    expect(proposed.last!.apply).toBeUndefined();
    expect(replayBlock(peaks, before, []).last).toBeUndefined();
    expect(replayBlock(peaks, before, events).solution).toEqual({ kind: 'place', at: [1, -1] });
  });
});

describe('defaults and settings', () => {
  it('starts a landscape on Metropolis with temperatures that suit the function', () => {
    const two = annealDefaults(peaks);
    expect(two.seed).toBe(7);
    expect(two.params).toEqual({
      rule: 'metropolis',
      cooling: { metropolis: { curve: 'geometric', start: 0.3, end: 0.01 }, fixed: { curve: 'smooth', start: 0.4, end: 0.01 } },
      movesPerBlock: 20,
      step: 1,
      tourMove: 'inversion',
      stop: { generationLimit: 100 },
    });
    const rastrigin = annealDefaults({ problem: 'landscape', function: 'rastrigin' }).params;
    expect([rastrigin.step, rastrigin.stop.generationLimit, rastrigin.cooling.metropolis.start, rastrigin.cooling.metropolis.end]).toEqual([0.3, 200, 10, 0.1]);
    const himmelblau = annealDefaults({ problem: 'landscape', function: 'himmelblau' }).params;
    expect([himmelblau.step, himmelblau.stop.generationLimit, himmelblau.cooling.metropolis.start, himmelblau.cooling.metropolis.end]).toEqual([0.5, 100, 20, 0.1]);
  });

  it("scales a tour's temperature to its roads", () => {
    const d = annealDefaults(berlin);
    expect(d.seed).toBe(3);
    expect(d.params).toMatchObject({ rule: 'metropolis', movesPerBlock: 1000, tourMove: 'inversion', stop: { generationLimit: 200 } });
    expect(d.params.cooling).toEqual({ metropolis: { curve: 'geometric', start: 200, end: 2 }, fixed: { curve: 'geometric', start: 0.4, end: 0.0001 } });
    // a circle of radius 100 with 10 cities has roads of about 62
    expect(annealDefaults({ problem: 'tsp', map: { instance: 'circle', n: 10, seed: 1 } }).params.cooling.metropolis).toEqual({ curve: 'geometric', start: 90, end: 0.9 });
  });

  it('names what is wrong with a setting', () => {
    const good = annealDefaults(peaks).params;
    expect(validateAnnealParams(good)).toEqual([]);
    const problems = (over: Partial<AnnealParams>) => validateAnnealParams({ ...good, ...over }).join(' | ');
    expect(problems({ movesPerBlock: 0 })).toMatch(/moves per block.*1 to 1,000/i);
    expect(problems({ movesPerBlock: 1001 })).toMatch(/moves per block/i);
    expect(problems({ stop: { generationLimit: 2001 } })).toMatch(/number of blocks.*1 to 2,000/i);
    expect(problems({ step: 0 })).toMatch(/step/i);
    expect(problems({ cooling: { ...good.cooling, metropolis: { curve: 'geometric', start: 1, end: 0 } } })).toMatch(/geometric.*above 0/i);
    expect(problems({ cooling: { ...good.cooling, metropolis: { curve: 'linear', start: 1, end: 0 } } })).toBe('');
    expect(problems({ cooling: { ...good.cooling, fixed: { curve: 'linear', start: 1.5, end: 0.1 } } })).toMatch(/chance.*0 to 1/i);
  });

  it('needs a reset to change the example', () => {
    expect(annealAlgorithm.setupDifferences(peaks, { ...peaks })).toEqual([]);
    expect(annealAlgorithm.setupDifferences(peaks, berlin)).toEqual(['problem']);
    expect(annealAlgorithm.setupDifferences(peaks, { problem: 'landscape', function: 'rastrigin' })).toEqual(['function']);
    expect(annealAlgorithm.setupDifferences(circle5, berlin)).toEqual(['map']);
  });

  it('warns about a very long run', () => {
    expect(annealAlgorithm.warnings(berlin, params(berlin))).toEqual([]);
    expect(annealAlgorithm.warnings(berlin, params(berlin, { stop: { generationLimit: 2000 } })).join()).toMatch(/2,000,000 moves/);
  });
});
