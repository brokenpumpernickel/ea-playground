import { describe, expect, it } from 'vitest';
import { createRun } from '../../run';
import type { Rng } from '../../run/rng';
import { tspInstance } from '../tsp';
import {
  acoAlgorithm,
  acoDefaults,
  acoSetupOf,
  choiceAt,
  colonyOf,
  defaultTau0,
  lambdaBranching,
  planDeposits,
  replayIteration,
  validateAcoParams,
  validateAcoSetup,
  type AcoEvent,
  type AcoGridSetup,
  type AcoTspSetup,
  type AcoParams,
  type AcoSetup,
  type ChoiceEvent,
} from './colony';

/** A generator that hands out these numbers and fails when asked for more. */
const scripted = (...values: number[]): Rng & { left: () => number } => ({
  next() {
    const value = values.shift();
    if (value === undefined) throw new Error('drew more numbers than expected');
    return value;
  },
  left: () => values.length,
});

// five cities evenly on a circle of radius 100: neighbours a = 200·sin 36° apart, the others b = 200·sin 72°
const a = 200 * Math.sin(Math.PI / 5);
const b = 200 * Math.sin((2 * Math.PI) / 5);
const circle5 = (ants: number, tau0 = 1): AcoTspSetup => ({ problem: 'tsp', map: { instance: 'circle', n: 5, seed: 1 }, ants, tau0 });
const params = (over: Partial<AcoParams> = {}): AcoParams => ({
  alpha: 1,
  beta: 2,
  rho: 0.5,
  q: 1,
  rule: 'all',
  elite: 5,
  ranked: 6,
  bounds: false,
  stop: { generationLimit: 10, atOptimum: false },
  ...over,
});
const of = <K extends AcoEvent['kind']>(events: readonly AcoEvent[], kind: K) => events.filter((e) => e.kind === kind) as Extract<AcoEvent, { kind: K }>[];
/** The pheromone on the road between two cities of a five-city map. */
const road = (tau: readonly number[], i: number, j: number) => tau[i * 5 + j]!;

describe('an ant on a map', () => {
  it('weighs the cities not yet visited by τ^α · η^β, with η = 1 / distance', () => {
    const start = acoAlgorithm.start(circle5(1), scripted()).state;
    const choice = choiceAt(circle5(1), start.tau, params(), [0]);
    expect(choice.from).toBe(0);
    expect(choice.candidates).toEqual([1, 2, 3, 4]);
    expect(choice.eta![0]).toBeCloseTo(1 / a, 12);
    expect(choice.eta![1]).toBeCloseTo(1 / b, 12);
    // with equal pheromone the shares are b² : a² : a² : b² over 2(a² + b²) = 4·100², which the golden ratio makes 0.3618 and 0.1382
    const shares = choice.probabilities;
    expect(shares[0]).toBeCloseTo((5 + Math.sqrt(5)) / 20, 12);
    expect(shares[1]).toBeCloseTo((5 - Math.sqrt(5)) / 20, 12);
    expect(shares.reduce((s, p) => s + p, 0)).toBeCloseTo(1, 12);
  });

  it('picks the candidate whose share, counted in city order, the draw falls in', () => {
    // from city 1: u = 0.4 is past city 2's 0.3618 and inside city 3's share
    const rng = scripted(0.4, 0.1, 0.1);
    const { events } = acoAlgorithm.step(acoAlgorithm.start(circle5(1), scripted()).state, circle5(1), params(), rng);
    const choices = of(events, 'choice');
    expect(choices.map((c) => c.chosen)).toEqual([2, 1, 3, 4]);
    expect(rng.left()).toBe(0);
  });

  it('draws nothing for the last city, which is the only one left', () => {
    const rng = scripted(0.1, 0.1, 0.1);
    const { events } = acoAlgorithm.step(acoAlgorithm.start(circle5(1), scripted()).state, circle5(1), params(), rng);
    const choices = of(events, 'choice');
    expect(choices.map((c) => c.u)).toEqual([0.1, 0.1, 0.1, null]);
    expect(choices.map((c) => c.stage)).toEqual(['a1', 'a1', 'a1', 'a1']);
    expect(choices.map((c) => c.micro)).toEqual([1, 2, 3, 4]);
    expect(choices[3]).toMatchObject({ chosen: 4, done: { value: expect.closeTo(5 * a, 9) } });
  });

  it('starts ant k at city k, wrapping round when there are more ants than cities', () => {
    const rng = { next: () => 0.5 };
    const { state } = acoAlgorithm.step(acoAlgorithm.start(circle5(7), scripted()).state, circle5(7), params(), rng);
    expect(state.ants.map((ant) => ant.path[0])).toEqual([0, 1, 2, 3, 4, 0, 1]);
    expect(state.ants.every((ant) => new Set(ant.path).size === 5)).toBe(true);
  });

  it('makes the candidates equally likely when every one of them weighs 0', () => {
    const tau = Array.from({ length: 25 }, () => 0);
    const choice = choiceAt(circle5(1), tau, params(), [0, 1]);
    expect(choice.even).toBe(true);
    expect(choice.probabilities).toEqual([1 / 3, 1 / 3, 1 / 3]);
  });

  it('with α = 0 ignores the pheromone, with β = 0 the distances', () => {
    const tau = Array.from({ length: 25 }, (_, k) => (k === 1 ? 9 : 1));
    expect(choiceAt(circle5(1), tau, params({ alpha: 0 }), [0]).probabilities[0]).toBeCloseTo((5 + Math.sqrt(5)) / 20, 12);
    expect(choiceAt(circle5(1), tau, params({ beta: 0 }), [0]).probabilities).toEqual([9 / 12, 1 / 12, 1 / 12, 1 / 12]);
  });
});

describe('evaporation and deposit', () => {
  it('halves every road at ρ = 0.5, then adds Q / L to each road of the tour, both ways', () => {
    const { state, events } = acoAlgorithm.step(acoAlgorithm.start(circle5(1), scripted()).state, circle5(1), params(), scripted(0.1, 0.1, 0.1));
    expect(of(events, 'evaporate')).toEqual([{ stage: 'evaporate', kind: 'evaporate', micro: null, rho: 0.5 }]);
    const [deposit] = of(events, 'deposit');
    expect(deposit).toMatchObject({ stage: 'deposit', micro: 1, who: 'ant', ant: 1, weight: 1, path: [0, 1, 2, 3, 4] });
    expect(deposit!.amount).toBeCloseTo(1 / (5 * a), 15);
    expect(road(state.tau, 0, 1)).toBeCloseTo(0.5 + 1 / (5 * a), 15);
    expect(road(state.tau, 1, 0)).toBeCloseTo(0.5 + 1 / (5 * a), 15);
    expect(road(state.tau, 4, 0)).toBeCloseTo(0.5 + 1 / (5 * a), 15);
    expect(road(state.tau, 0, 2)).toBe(0.5);
    expect(road(state.tau, 0, 0)).toBe(0);
  });

  it('records the best so far, the iteration best and mean, and the length of each tour', () => {
    const { state } = acoAlgorithm.step(acoAlgorithm.start(circle5(2), scripted()).state, circle5(2), params(), scripted(0.1, 0.1, 0.1, 0.4, 0.1, 0.1));
    const lengths = state.ants.map((ant) => ant.value);
    expect(lengths[0]).toBeCloseTo(5 * a, 9);
    expect(lengths[1]).toBeGreaterThan(5 * a);
    expect(state.iterationBest).toBeCloseTo(5 * a, 9);
    expect(state.mean).toBeCloseTo((lengths[0]! + lengths[1]!) / 2, 9);
    expect(state.best).toMatchObject({ ant: 1, iteration: 1, path: [0, 1, 2, 3, 4] });
  });
});

describe('the update rules', () => {
  const ants = [
    { ant: 1, path: [0], value: 30 },
    { ant: 2, path: [1], value: 10 },
    { ant: 3, path: [2], value: 20 },
    { ant: 4, path: [3], value: 10 },
  ];
  const best = { ant: 9, iteration: 2, path: [4], value: 8 };
  const plan = (rule: AcoParams['rule'], over: Partial<AcoParams> = {}) =>
    planDeposits(ants, best, params({ rule, q: 120, ...over }), 'shorter').map((d) => [d.who, d.ant, d.rank, d.weight, d.amount]);

  it('uses the best so far as this iteration has left it: in iteration 1, its best ant', () => {
    const { events } = acoAlgorithm.step(acoAlgorithm.start(circle5(1), scripted()).state, circle5(1), params({ rule: 'best-so-far' }), scripted(0.1, 0.1, 0.1));
    expect(of(events, 'deposit')).toMatchObject([{ who: 'best', ant: 1, iteration: 1, weight: 1, path: [0, 1, 2, 3, 4] }]);
  });
  it('All ants: every ant adds Q / L', () => {
    expect(plan('all')).toEqual([['ant', 1, null, 1, 4], ['ant', 2, null, 1, 12], ['ant', 3, null, 1, 6], ['ant', 4, null, 1, 12]]);
  });
  it('Elitist: every ant, then the best so far e times', () => {
    expect(plan('elitist', { elite: 3 }).at(-1)).toEqual(['best', 9, null, 3, 45]);
    expect(plan('elitist')).toHaveLength(5);
  });
  it('n best, ranked: the best so far n + 1 times, then the n best of the iteration n, n − 1, … times, ties to the lower ant', () => {
    expect(plan('ranked', { ranked: 2 })).toEqual([['best', 9, null, 3, 45], ['ant', 2, 1, 2, 24], ['ant', 4, 2, 1, 12]]);
  });
  it('n best, ranked with fewer ants than n: all of them, still weighted from n down', () => {
    expect(plan('ranked', { ranked: 6 }).map((d) => d[3])).toEqual([7, 6, 5, 4, 3]);
  });
  it('Iteration best and Best so far: one deposit each', () => {
    expect(plan('iteration-best')).toEqual([['ant', 2, 1, 1, 12]]);
    expect(plan('best-so-far')).toEqual([['best', 9, null, 1, 15]]);
  });
  it('on the grid the better ant has the larger q, and an ant adds Q × q', () => {
    const grid = [{ ant: 1, path: [0, 0], value: 0.25 }, { ant: 2, path: [1, 1], value: 0.5 }];
    expect(planDeposits(grid, null, params({ rule: 'iteration-best', q: 2 }), 'higher')).toMatchObject([{ ant: 2, weight: 1, amount: 1 }]);
  });
});

describe('the MAX–MIN bounds', () => {
  it('hold every road between τmin = τmax / (2n) and τmax = Q / (ρ · L_best), and count the roads moved', () => {
    const { state, events } = acoAlgorithm.step(acoAlgorithm.start(circle5(1, 10), scripted()).state, circle5(1, 10), params({ bounds: true }), scripted(0.1, 0.1, 0.1));
    const hi = 1 / (0.5 * 5 * a);
    const [clamp] = of(events, 'clamp');
    expect(clamp).toMatchObject({ stage: 'deposit', micro: 2 });
    expect(clamp!.hi).toBeCloseTo(hi, 15);
    expect(clamp!.lo).toBeCloseTo(hi / 10, 15);
    // every road was 5 after evaporation, far above τmax: all twenty are lowered, none raised
    expect(clamp).toMatchObject({ raised: 0, lowered: 20 });
    expect(road(state.tau, 0, 1)).toBeCloseTo(hi, 15);
    expect(road(state.tau, 0, 0)).toBe(0);
    expect(state.bounds).toEqual({ lo: clamp!.lo, hi: clamp!.hi });
  });
});

describe('the λ-branching factor', () => {
  it('counts, for each row, the values at or above its smallest plus 5% of its range, and averages them', () => {
    // row 0 (roads from city 1): 1, 2.5, 1, 21 → at or above 1 + 0.05 × 20 = 2 the 2.5 and the 21; the other rows all 3 → all four
    const tau: number[] = Array.from({ length: 25 }, (_, k) => (k % 6 === 0 ? 0 : 3));
    tau[1] = tau[3] = 1;
    tau[2] = 2.5;
    tau[4] = 21;
    expect(lambdaBranching(circle5(1), tau)).toBeCloseTo((2 + 4 + 4 + 4 + 4) / 5, 12);
  });
  it('on the grid, per variable', () => {
    const grid: AcoSetup = { problem: 'grid', function: 'two-peaks', values: 4, ants: 1, tau0: 1 };
    expect(lambdaBranching(grid, [1, 1, 1, 1, 0, 0, 10, 10])).toBe((4 + 2) / 2);
  });
});

describe('an ant on a grid', () => {
  const grid: AcoGridSetup = { problem: 'grid', function: 'two-peaks', values: 5, ants: 1, tau0: 1 };
  it('chooses x, then y, each in proportion to τ^α of its values', () => {
    const tau = [1, 1, 2, 1, 5, 3, 1, 1, 1, 4];
    const x = choiceAt(grid, tau, params({ alpha: 2 }), []);
    expect(x).toMatchObject({ row: 0, from: null, candidates: [0, 1, 2, 3, 4] });
    expect(x.probabilities).toEqual([1 / 32, 1 / 32, 4 / 32, 1 / 32, 25 / 32]);
    expect(choiceAt(grid, tau, params({ alpha: 1 }), [4]).probabilities).toEqual([0.3, 0.1, 0.1, 0.1, 0.4]);
  });
  it('scores a point by q, how far its fitness is from the grid’s worst to its best', () => {
    const colony = colonyOf(grid);
    expect(colony.values).toEqual([-5, -2.5, 0, 2.5, 5]);
    // on this coarse grid the broad hill's top (−2.5, −2.5) is the best point and (5, 5) the worst, f ≈ 6 × 10⁻⁷
    expect(colony.valueOf([1, 1])).toBe(1);
    expect(colony.valueOf([4, 4])).toBe(0);
    // (0, 0): 0.6 · e^(−12.5 / 8) of the broad hill's 0.6, less a ten-millionth for the worst point
    expect(colony.valueOf([2, 2])).toBeCloseTo(Math.exp(-1.5625), 5);
  });
  it('adds an ant’s deposit to its x value’s cell and its y value’s cell', () => {
    const { state, events } = acoAlgorithm.step(acoAlgorithm.start(grid, scripted()).state, grid, params({ rho: 0.1 }), scripted(0.3, 0.9));
    expect(of(events, 'choice').map((c) => [c.row, c.chosen, c.micro])).toEqual([[0, 1, 1], [1, 4, 2]]);
    const amount = of(events, 'deposit')[0]!.amount;
    expect(state.tau[1]).toBeCloseTo(0.9 + amount, 15);
    expect(state.tau[5 + 4]).toBeCloseTo(0.9 + amount, 15);
    expect(state.tau[0]).toBeCloseTo(0.9, 15);
  });
  it('counts a point within a thousandth of the fitness range of the best grid point as reaching it', () => {
    const himmelblau = colonyOf({ problem: 'grid', function: 'himmelblau', values: 41, ants: 1, tau0: 1 });
    // (−2.75, 3.25) is the grid point next to the minimum at (−2.805, 3.131), f = 0.695 there
    const at = (x: number, y: number) => [himmelblau.values.indexOf(x), himmelblau.values.indexOf(y)];
    expect(himmelblau.reached(himmelblau.valueOf(at(-2.75, 3.25)))).toBe(true);
    expect(himmelblau.reached(himmelblau.valueOf(at(-2.5, 3.25)))).toBe(false);
  });
});

describe('the run layer', () => {
  const setup = acoSetupOf('tsp', { instance: 'burma14', n: 10, seed: 1 });
  it('makes an iteration a cycle: ant stages, evaporate, deposit; a micro-step per choice and deposit, evaporation seen on entering', () => {
    const run = createRun(acoAlgorithm, { setup, params: acoDefaults(setup).params, seed: 1 });
    run.forwardCycle();
    run.forwardCycle();
    const layout = run.layout(1);
    expect(layout.map((s) => s.stage)).toEqual([...Array.from({ length: 14 }, (_, k) => `a${k + 1}`), 'evaporate', 'deposit']);
    expect(layout.map((s) => s.micros)).toEqual([...Array(14).fill(13), 0, 14]);
  });

  it('is reproducible, and regenerates the same events from a snapshot', () => {
    const make = () => createRun(acoAlgorithm, { setup, params: acoDefaults(setup).params, seed: 5 }, { eventCacheSize: 0 });
    const one = make();
    const two = make();
    for (let k = 0; k < 6; k++) { one.forwardCycle(); two.forwardCycle(); }
    expect(two.snapshot(6).state).toEqual(one.snapshot(6).state);
    expect(one.events(3)).toEqual(two.events(3));
    expect(one.events(3)).toEqual(one.events(3));
  });

  it('replays an iteration to any point, ending in the pheromone it left', () => {
    const p = { ...acoDefaults(setup).params, rule: 'ranked' as const, bounds: true };
    const run = createRun(acoAlgorithm, { setup, params: p, seed: 2 });
    for (let k = 0; k < 4; k++) run.forwardCycle();
    const before = run.snapshot(3).state;
    const events = run.events(4);
    const end = replayIteration(setup, before, events);
    expect(end.tau).toEqual(run.snapshot(4).state.tau);
    expect(end.ants).toHaveLength(14);
    // part way: three choices of ant 2
    const some = events.filter((e) => e.kind === 'choice').slice(0, 13 + 3);
    const mid = replayIteration(setup, before, some);
    expect(mid.tau).toEqual(before.tau);
    expect(mid.ants).toHaveLength(1);
    expect(mid.current).toEqual({ ant: 2, path: (some.at(-1) as ChoiceEvent).path });
    expect(mid.current!.path).toHaveLength(4);
  });

  it('reports the optimum once the best so far reaches it, when asked to stop there, and the iteration limit', () => {
    const small: AcoSetup = { problem: 'tsp', map: { instance: 'circle', n: 5, seed: 1 }, ants: 5, tau0: 1 };
    const optimum = 10 * 100 * Math.sin(Math.PI / 5);
    for (const atOptimum of [true, false]) {
      const run = createRun(acoAlgorithm, { setup: small, params: params({ stop: { generationLimit: 3, atOptimum } }), seed: 1 });
      for (let k = 1; k <= 3; k++) {
        run.forwardCycle();
        const { state, stops } = run.snapshot(k);
        const found = Math.abs(state.best!.value - optimum) < 1e-9;
        expect(stops).toEqual([...(k === 3 ? ['generation-limit'] : []), ...(found && atOptimum ? ['optimum'] : [])]);
      }
      expect(Math.abs(run.snapshot(3).state.best!.value - optimum)).toBeLessThan(1e-9);
    }
  });
});

describe('defaults, validation and differences', () => {
  it('gives a map one ant per city and τ0 = m / L_nn; with the bounds on, 1 / (ρ · L_nn)', () => {
    const setup = acoSetupOf('tsp', { instance: 'burma14', n: 10, seed: 1 });
    const nn = tspInstance({ instance: 'burma14', n: 10, seed: 1 }).nearestNeighbour.length;
    expect(setup).toMatchObject({ ants: 14, tau0: 14 / nn });
    expect(defaultTau0(setup, { ...acoDefaults(setup).params, bounds: true })).toBeCloseTo(1 / (0.5 * nn), 15);
    expect(acoDefaults(setup).params).toMatchObject({ alpha: 1, beta: 2, rho: 0.5, q: 1, rule: 'all', elite: 14, ranked: 6, bounds: false, stop: { generationLimit: 100, atOptimum: false } });
    expect(acoDefaults(acoSetupOf('tsp', { instance: 'berlin52', n: 10, seed: 1 })).params.stop.generationLimit).toBe(200);
  });
  it('gives the grid 41 values, 20 ants, τ0 = 1 (with the bounds, Q / ρ) and ρ = 0.1', () => {
    const grid = acoSetupOf('grid', 'two-peaks');
    expect(grid).toEqual({ problem: 'grid', function: 'two-peaks', values: 41, ants: 20, tau0: 1 });
    expect(acoDefaults(grid).params).toMatchObject({ rho: 0.1, stop: { generationLimit: 50 } });
    expect(defaultTau0(grid, { ...acoDefaults(grid).params, bounds: true })).toBe(10);
  });
  it('says in words what cannot be run', () => {
    expect(validateAcoParams(params({ rho: 0 }))).toEqual(['ρ must be a number above 0 and at most 1.']);
    expect(validateAcoParams(params({ alpha: -1, ranked: 0 }))).toEqual(['α must be a number from 0 to 10.', 'n (the number of ranked ants) must be a whole number from 1 to 100.']);
    expect(validateAcoSetup({ ...circle5(0), tau0: 0 })).toEqual(['The number of ants must be a whole number from 1 to 100.', 'The starting pheromone τ0 must be a number above 0.']);
    expect(validateAcoSetup({ problem: 'grid', function: 'two-peaks', values: 7, ants: 5, tau0: 1 })).toEqual(['The number of values per variable must be a whole number from 8 to 64.']);
  });
  it('names the setup fields that differ', () => {
    const grid = acoSetupOf('grid', 'two-peaks');
    expect(acoAlgorithm.setupDifferences(grid, { ...grid, values: 21, tau0: 2 })).toEqual(['values', 'tau0']);
    expect(acoAlgorithm.setupDifferences(grid, circle5(5))).toEqual(['problem']);
    expect(acoAlgorithm.setupDifferences(circle5(5), { ...circle5(5), map: { instance: 'circle', n: 6, seed: 1 } })).toEqual(['map']);
  });
  it('warns when n is more ants than there are', () => {
    expect(acoAlgorithm.warnings(circle5(4), params({ rule: 'ranked', ranked: 6 }))).toEqual(['There are only 4 ants, so all of them deposit under “n best, ranked” (n = 6).']);
  });
});

