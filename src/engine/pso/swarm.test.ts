import { describe, expect, it } from 'vitest';
import { createRun } from '../../run';
import type { Rng } from '../../run/rng';
import { createRng } from '../../run/rng';
import {
  followsOf,
  inertiaAt,
  psoAlgorithm,
  psoDefaults,
  psoSetupOf,
  replaySwarm,
  swarmStateOf,
  validatePsoParams,
  validatePsoSetup,
  type PsoMoveEvent,
  type PsoEvent,
  type PsoParams,
  type PsoSetup,
  type PsoState,
} from './swarm';

/** A generator that gives these numbers in turn. */
const fixed = (...values: number[]): Rng => {
  let k = 0;
  return { next: () => values[k++ % values.length]! };
};

const single: PsoSetup = { function: 'single-peak', particles: 3, velocities: 'uniform' };
const params = (over: Partial<PsoParams> = {}): PsoParams => ({ ...psoDefaults(single).params, ...over });
const moves = (events: readonly PsoEvent[]) => events.filter((e): e is PsoMoveEvent => e.kind === 'move');

describe('placing the swarm', () => {
  it('puts every particle inside the bounds with a velocity of at most a quarter of the range each way; where it starts is its personal best', () => {
    const setup = psoSetupOf('rastrigin');
    const { state, events } = psoAlgorithm.start(setup, createRng(5));
    expect(state.x).toHaveLength(20);
    for (const [x, y] of state.x) for (const v of [x, y]) expect(v >= -5.12 && v <= 5.12).toBe(true);
    for (const [a, b] of state.v) for (const v of [a, b]) expect(Math.abs(v)).toBeLessThanOrEqual(10.24 / 4);
    expect(state.p).toEqual(state.x);
    expect(state.pf).toEqual(state.f);
    expect(state.iteration).toBe(0);
    expect(events).toEqual([{ stage: 'setup', kind: 'setup', micro: null }]);
  });

  it('draws x and y of every particle first, then the velocities (as the mock), and with zero velocities draws none', () => {
    const draws = [0.5, 0.25, 0.75, 1 - 2 ** -32, 0.5, 0.5, 0, 0.75];
    const { state } = psoAlgorithm.start({ function: 'single-peak', particles: 2, velocities: 'uniform' }, fixed(...draws));
    expect(state.x).toEqual([[0, -2.5], [2.5, 5 - 10 * 2 ** -32]]);
    // (u − 0.5) · range / 2
    expect(state.v).toEqual([[0, 0], [-2.5, 1.25]]);
    const still = psoAlgorithm.start({ function: 'single-peak', particles: 2, velocities: 'zero' }, fixed(...draws)).state;
    expect(still.v).toEqual([[0, 0], [0, 0]]);
  });

  it('gives fitness f where f is maximised and −f where it is minimised', () => {
    const peak = swarmStateOf(single, [[2, -1]], [[0, 0]]);
    expect(peak.f[0]).toBe(1);
    const himmelblau = swarmStateOf({ function: 'himmelblau' }, [[0, 0]], [[0, 0]]);
    expect(himmelblau.f[0]).toBe(-(121 + 49));
  });
});

describe('who follows whom', () => {
  it('in the swarm everyone follows the best personal best; a tie goes to the lowest-numbered', () => {
    expect(followsOf([1, 3, 2, 3], 'swarm')).toEqual([1, 1, 1, 1]);
  });
  it('on the ring each follows the best of itself and its two neighbours by number, wrapping round', () => {
    expect(followsOf([5, 1, 2, 3, 4], 'ring')).toEqual([0, 0, 3, 4, 0]);
    // a tie between neighbours goes to the lowest-numbered
    expect(followsOf([2, 1, 2, 0], 'ring')).toEqual([0, 0, 2, 0]);
    expect(followsOf([0, 2, 2, 0], 'ring')).toEqual([1, 1, 1, 2]);
  });
  it('with two particles each neighbour is the same particle', () => {
    expect(followsOf([1, 2], 'ring')).toEqual([1, 1]);
  });
});

describe('a move', () => {
  // particle 1 at (0, 0) with v (1, −1), its personal best (1, 1); particle 2 at (2, −1) is the best (the peak)
  const before = (): PsoState => ({ ...swarmStateOf(single, [[0, 0], [2, -1], [-4, 4]], [[1, -1], [0, 0], [0, 0]]), p: [[1, 1], [2, -1], [-4, 4]] });

  it('adds the inertia, the cognitive pull and the social pull, with r₁ and r₂ drawn for x and for y', () => {
    const state = { ...before(), pf: [0.5, 1, 0] };
    const { events } = psoAlgorithm.step(state, single, params({ inertia: 0.5, c1: 2, c2: 1 }), fixed(0.5, 0.25, 1 - 2 ** -32, 0.5));
    const m = moves(events)[0]!;
    expect(m).toMatchObject({ stage: 'move', micro: 1, particle: 0, w: 0.5, follows: 1, x: [0, 0], v: [1, -1], p: [1, 1], g: [2, -1], r1: [0.5, 0.25], r2: [1 - 2 ** -32, 0.5] });
    expect(m.inertia).toEqual([0.5, -0.5]);
    // c₁ · r₁ · (p − x) = 2 · (0.5, 0.25) · (1, 1)
    expect(m.cognitive).toEqual([1, 0.5]);
    // c₂ · r₂ · (g − x) = 1 · (≈1, 0.5) · (2, −1)
    expect(m.social[0]).toBeCloseTo(2, 9);
    expect(m.social[1]).toBe(-0.5);
    expect(m.velocity[0]).toBeCloseTo(3.5, 9);
    expect(m.velocity[1]).toBe(-0.5);
    expect(m.position[0]).toBeCloseTo(3.5, 9);
    expect(m.position[1]).toBe(-0.5);
    expect(m.walls).toEqual([null, null]);
    expect(m.limited).toEqual([false, false]);
  });

  it('on the ring, follows the best of its neighbourhood from the first iteration', () => {
    const state = swarmStateOf(single, [[-4, -4], [2, -1], [4, 4], [-4, 4]], [[0, 0], [0, 0], [0, 0], [0, 0]]);
    const { events } = psoAlgorithm.step(state, { ...single, particles: 4 }, params({ topology: 'ring' }), createRng(1));
    expect(moves(events).map((m) => m.follows)).toEqual(followsOf(state.pf, 'ring'));
    expect(moves(events).map((m) => m.follows)).not.toEqual([1, 1, 1, 1]);
  });

  it('moves every particle from the bests as they stood at the start of the iteration', () => {
    const { events } = psoAlgorithm.step(before(), single, params(), createRng(3));
    for (const m of moves(events)) expect(m.g).toEqual([2, -1]);
    expect(moves(events).map((m) => m.micro)).toEqual([1, 2, 3]);
  });

  it('absorbs at a wall: stops there and that part of the velocity becomes 0', () => {
    const state = swarmStateOf(single, [[4, 0]], [[3, 0]]);
    const m = moves(psoAlgorithm.step(state, { ...single, particles: 1 }, params({ inertia: 1, c1: 0, c2: 0 }), fixed(0.5)).events)[0]!;
    expect(m.landed).toEqual([7, 0]);
    expect(m.position).toEqual([5, 0]);
    expect(m.after).toEqual([0, 0]);
    expect(m.walls).toEqual([{ kind: 'absorb', wall: 5, beyond: false }, null]);
  });

  it('reflects at a wall: the overshoot comes back and that part of the velocity reverses; past the whole range it stops at the far wall', () => {
    const state = swarmStateOf(single, [[4, -4]], [[3, -12]]);
    const m = moves(psoAlgorithm.step(state, { ...single, particles: 1 }, params({ inertia: 1, c1: 0, c2: 0, boundary: 'reflect' }), fixed(0.5)).events)[0]!;
    expect(m.landed).toEqual([7, -16]);
    // 2 · 5 − 7 = 3; 2 · (−5) − (−16) = 6, past the far wall at 5
    expect(m.position).toEqual([3, 5]);
    expect(m.after).toEqual([-3, 12]);
    expect(m.walls).toEqual([{ kind: 'reflect', wall: 5, beyond: false }, { kind: 'reflect', wall: -5, beyond: true }]);
  });

  it('lets a particle fly out: it goes on, is not evaluated, and its personal best stays', () => {
    const state = swarmStateOf(single, [[4, 0]], [[3, 0]]);
    const { state: after, events } = psoAlgorithm.step(state, { ...single, particles: 1 }, params({ inertia: 1, c1: 0, c2: 0, boundary: 'fly' }), fixed(0.5));
    expect(moves(events)[0]!.position).toEqual([7, 0]);
    expect(events.find((e) => e.kind === 'evaluate')).toMatchObject({ particle: 0, position: [7, 0], fitness: null, improved: false });
    expect(after.f).toEqual([null]);
    expect(after.p).toEqual([[4, 0]]);
    expect(after.outside).toBe(1);
  });

  it('holds each part of the velocity within the speed limit, a share of the range', () => {
    const state = swarmStateOf(single, [[0, 0]], [[3, -0.5]]);
    const m = moves(psoAlgorithm.step(state, { ...single, particles: 1 }, params({ inertia: 1, c1: 0, c2: 0, vmax: 0.2 }), fixed(0.5)).events)[0]!;
    expect(m.raw).toEqual([3, -0.5]);
    expect(m.limit).toBe(2);
    expect(m.velocity).toEqual([2, -0.5]);
    expect(m.limited).toEqual([true, false]);
    expect(moves(psoAlgorithm.step(state, { ...single, particles: 1 }, params({ inertia: 1, c1: 0, c2: 0 }), fixed(0.5)).events)[0]!.limit).toBeNull();
  });
});

describe('evaluate and share', () => {
  it('replaces a personal best only by a strictly better place', () => {
    // two particles that stay put (no velocity, no pulls): equal fitness is not better
    const state = swarmStateOf(single, [[2, -1], [0, 0]], [[0, 0], [0, 0]]);
    const { events } = psoAlgorithm.step(state, { ...single, particles: 2 }, params({ c1: 0, c2: 0 }), fixed(0.5));
    expect(events.filter((e) => e.kind === 'evaluate').map((e) => e.kind === 'evaluate' && e.improved)).toEqual([false, false]);
  });

  it('shares once, at the end: whom each particle follows, before and after, and the best so far', () => {
    // particle 2 flies onto the peak; particle 1 follows it from then on
    const state = swarmStateOf(single, [[-4, -4], [1, -1]], [[0, 0], [1, 0]]);
    const { state: after, events } = psoAlgorithm.step(state, { ...single, particles: 2 }, params({ inertia: 1, c1: 0, c2: 0 }), fixed(0.5));
    const share = events.at(-1)!;
    expect(share).toMatchObject({ stage: 'share', kind: 'share', micro: null, before: [1, 1], follows: [1, 1], swarmBest: 1, improvedBest: true });
    expect(after.best).toEqual({ position: [2, -1], fitness: 1, iteration: 1, particle: 1 });
    expect(events.map((e) => e.stage)).toEqual(['move', 'move', 'evaluate', 'evaluate', 'share']);
  });
});

describe('the inertia', () => {
  it('is constant, or falls in a straight line from w at the first iteration to w_end at the last', () => {
    const p = params({ inertia: 0.9, inertiaEnd: 0.4, stop: { generationLimit: 11, atOptimum: false, epsilon: 0.001 } });
    expect(inertiaAt(p, 1)).toBe(0.9);
    expect(inertiaAt({ ...p, fall: true }, 1)).toBe(0.9);
    expect(inertiaAt({ ...p, fall: true }, 6)).toBeCloseTo(0.65, 12);
    expect(inertiaAt({ ...p, fall: true }, 11)).toBeCloseTo(0.4, 12);
    expect(inertiaAt({ ...p, fall: true, stop: { ...p.stop, generationLimit: 1 } }, 1)).toBe(0.9);
  });
});

describe('a run', () => {
  const run = (setup: PsoSetup, over: Partial<PsoParams>, seed: number, cycles: number) => {
    const r = createRun(psoAlgorithm, { setup, params: { ...psoDefaults(setup).params, ...over }, seed });
    for (let k = 0; k < cycles; k++) r.forwardCycle();
    return r;
  };

  it('is the same for the same seed, and replaying an iteration ends in its swarm', () => {
    const setup = psoSetupOf('two-peaks');
    const a = run(setup, { topology: 'ring', boundary: 'reflect' }, 4, 12);
    const b = run(setup, { topology: 'ring', boundary: 'reflect' }, 4, 12);
    expect(b.snapshot(12).state).toEqual(a.snapshot(12).state);
    // events made again from the snapshot before are the same as when the iteration was made
    const uncached = createRun(psoAlgorithm, { setup, params: { ...psoDefaults(setup).params, topology: 'ring', boundary: 'reflect' }, seed: 4 }, { eventCacheSize: 0 });
    for (let k = 0; k < 12; k++) uncached.forwardCycle();
    expect(uncached.events(5)).toEqual(a.events(5));
    expect(uncached.events(12)).toEqual(a.events(12));
    for (let k = 1; k <= 12; k++) {
      const so = replaySwarm(setup, a.snapshot(k - 1).state, a.events(k), 'ring');
      const end = a.snapshot(k).state;
      expect([so.x, so.v, so.f, so.p, so.pf, so.follows, so.swarmBest, so.best]).toEqual([end.x, end.v, end.f, end.p, end.pf, followsOf(end.pf, 'ring'), end.swarmBest, end.best]);
    }
  });

  it('replays part of an iteration: the moved particles at their new places, the rest where they were', () => {
    const setup = psoSetupOf('two-peaks');
    const r = run(setup, {}, 2, 3);
    const before = r.snapshot(2).state;
    const events = r.events(3);
    const so = replaySwarm(setup, before, events.slice(0, 5), 'swarm');
    expect(so.x.slice(0, 5)).toEqual(moves(events).slice(0, 5).map((m) => m.position));
    expect(so.x.slice(5)).toEqual(before.x.slice(5));
    expect(so.f.slice(0, 5)).toEqual([null, null, null, null, null]);
    expect(so.follows).toEqual(followsOf(before.pf, 'swarm'));
    expect(so.last).toBe(events[4]);
  });

  it('stops at the iteration limit, and within ε of the optimum when asked', () => {
    const setup = psoSetupOf('single-peak');
    const r = createRun(psoAlgorithm, { setup, params: { ...psoDefaults(setup).params, stop: { generationLimit: 100, atOptimum: true, epsilon: psoDefaults(setup).params.stop.epsilon } }, seed: 1 });
    const { cycles } = r.runUntil((s) => s.stops.length > 0);
    expect(r.snapshot(cycles).stops).toEqual(['optimum']);
    expect(cycles).toBeLessThan(20);
    const short = createRun(psoAlgorithm, { setup, params: { ...psoDefaults(setup).params, stop: { generationLimit: 3, atOptimum: false, epsilon: 0.001 } }, seed: 1 });
    expect(short.runUntil((s) => s.stops.length > 0).cycles).toBe(3);
    expect(short.snapshot(3).stops).toEqual(['generation-limit']);
  });

  // the mock's measurements (`.scratch/milestone-13-pso/mock/README.md`), on the app's engine
  it('reproduces the mock: two peaks, the swarm settles on the broad hill with seed 1; the ring finds the narrow one with seed 3 at iteration 7', () => {
    const swarm = run(psoSetupOf('two-peaks'), {}, 1, 100).snapshot(100).state;
    expect(swarm.best.fitness).toBeCloseTo(0.6, 4);
    expect(swarm.spread).toBeLessThan(0.01);
    const ring = run(psoSetupOf('two-peaks'), { topology: 'ring' }, 3, 7);
    expect(ring.snapshot(6).state.best.fitness).toBeLessThan(0.9);
    expect(ring.snapshot(7).state.best.fitness).toBeGreaterThan(0.9);
  });

  it('reproduces the mock: Rastrigin with social pull only stops in the hollow at (0, −0.995), seed 1', () => {
    const end = run(psoSetupOf('rastrigin'), { c1: 0 }, 1, 100).snapshot(100).state;
    expect(-end.best.fitness).toBeCloseTo(0.995, 3);
    expect(end.best.position[0]).toBeCloseTo(0, 3);
    expect(end.best.position[1]).toBeCloseTo(-0.995, 3);
  });
});

describe('checks', () => {
  it('refuses a setup it cannot run, in words', () => {
    expect(validatePsoSetup(psoSetupOf('himmelblau'))).toEqual([]);
    expect(validatePsoSetup({ function: 'nowhere' as never, particles: 1, velocities: 'sideways' as never })).toEqual([
      'The function must be one of single-peak, two-peaks, rastrigin, himmelblau.',
      'The number of particles must be a whole number from 2 to 60.',
      'The starting velocities must be uniform or zero.',
    ]);
  });
  it('refuses parameters it cannot use, in words', () => {
    expect(validatePsoParams(params())).toEqual([]);
    expect(validatePsoParams(params({ inertia: -1, inertiaEnd: 3, c1: 5, c2: Number.NaN, vmax: 2, topology: 'star' as never, boundary: 'wrap' as never, stop: { generationLimit: 0, atOptimum: true, epsilon: 0 } }))).toEqual([
      'w must be a number from 0 to 2.',
      'w at the end must be a number from 0 to 2.',
      'c₁ must be a number from 0 to 4.',
      'c₂ must be a number from 0 to 4.',
      'The speed limit must be a share of the range from 0 (no limit) to 1.',
      'The topology must be swarm or ring.',
      'The boundary rule must be absorb, reflect or fly.',
      'The number of iterations must be a whole number from 1 to 2,000.',
      'ε must be a number greater than 0.',
    ]);
  });
  it('names the setup fields that differ', () => {
    const a = psoSetupOf('two-peaks');
    expect(psoAlgorithm.setupDifferences(a, { ...a })).toEqual([]);
    expect(psoAlgorithm.setupDifferences(a, { function: 'rastrigin', particles: 30, velocities: 'zero' })).toEqual(['function', 'particles', 'velocities']);
  });
  it('warns when nothing slows the particles down', () => {
    const setup = psoSetupOf('two-peaks');
    expect(psoAlgorithm.warnings(setup, params())).toEqual([]);
    expect(psoAlgorithm.warnings(setup, params({ inertia: 1 }))).toEqual(['With w at 1 or more and no speed limit, nothing slows the particles down: expect them to swing ever wider.']);
    expect(psoAlgorithm.warnings(setup, params({ inertia: 1, vmax: 0.2 }))).toEqual([]);
  });
});
