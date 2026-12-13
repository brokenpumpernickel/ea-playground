import { describe, expect, it } from 'vitest';
import { acoAlgorithm, replayIteration, type AcoEvent, type AcoGridSetup, type AcoParams, type AcoSetup, type AcoTspSetup, type DepositEvent } from '../../engine';
import type { Rng } from '../../run/rng';
import { stepView, type StepShown } from './step-model';
import { tiny } from './words';

const scripted = (...values: number[]): Rng => ({
  next() {
    const value = values.shift();
    if (value === undefined) throw new Error('drew more numbers than expected');
    return value;
  },
});
const a = 200 * Math.sin(Math.PI / 5);
const circle5 = (ants: number, tau0 = 1): AcoTspSetup => ({ problem: 'tsp', map: { instance: 'circle', n: 5, seed: 1 }, ants, tau0 });
const params = (over: Partial<AcoParams> = {}): AcoParams => ({ alpha: 1, beta: 2, rho: 0.5, q: 1, rule: 'all', elite: 5, ranked: 6, bounds: false, stop: { generationLimit: 10, atOptimum: false }, ...over });

/** The screen at a point of iteration 1: the first `shown` events, standing in the given stage and micro-step. */
const at = (setup: AcoSetup, p: AcoParams, draws: number[], shown: number, stage: string, micro: number): StepShown => {
  const { state: before } = acoAlgorithm.start(setup, scripted());
  const { state: after, events } = acoAlgorithm.step(before, setup, p, scripted(...draws));
  const visible: AcoEvent[] = events.slice(0, shown);
  const deposits = events.filter((e): e is DepositEvent => e.kind === 'deposit');
  return { setup, params: p, cycle: 1, before, after, so: replayIteration(setup, before, visible), stage, micro, deposits };
};

describe('a choice on a map', () => {
  // from city 1 the neighbours 2 and 5 each have p = (5 + √5) / 20 = 0.362, cities 3 and 4 p = (5 − √5) / 20 = 0.138
  const shown = at(circle5(1), params(), [0.4, 0.1, 0.1], 1, 'a1', 1);
  const view = stepView(shown);

  it('names the ant, where it stands and how many cities are left', () => {
    expect(view).toMatchObject({ kind: 'choice', title: 'Ant 1: from city 1, where next?', note: 'choice 1 of 4 · 4 cities left' });
  });

  it('lists the candidates by their chance, the chosen one marked, with τ, η and τ^α·η^β', () => {
    if (view.kind !== 'choice') throw new Error('not a choice');
    expect(view.rows.map((r) => [r.label, r.p, r.chosen])).toEqual([['2', '0.362', false], ['5', '0.362', false], ['3', '0.138', true], ['4', '0.138', false]]);
    expect(view.rows[0]).toMatchObject({ distance: a.toFixed(1), tau: '1.00', eta: tiny(1 / a), weight: tiny(1 / a ** 2) });
    expect(view.more).toBeNull();
  });

  it('lays the shares out in city order and says where the draw fell', () => {
    if (view.kind !== 'choice') throw new Error('not a choice');
    expect(view.strip.map((s) => s.label)).toEqual(['2', '3', '4', '5']);
    expect(view.strip[1]!.from).toBeCloseTo((5 + Math.sqrt(5)) / 20, 12);
    expect(view.u).toBe(0.4);
    expect(view.outcome).toBe("u = 0.400 falls in city 3's share (0.362 to 0.500, counting in city order): the 3rd most likely.");
    expect(view.after).toBeNull();
  });

  it('makes the last city a move without a draw, and gives the tour’s length', () => {
    const last = stepView(at(circle5(1), params(), [0.1, 0.1, 0.1], 4, 'a1', 4));
    expect(last).toMatchObject({ kind: 'choice', u: null, rows: [], outcome: 'Only city 5 is left: the ant goes there without a draw, and then home to city 1.' });
    if (last.kind !== 'choice') throw new Error('not a choice');
    expect(last.after).toBe(`Tour complete: length ${(5 * a).toFixed(1)}, the shortest there is.`);
  });

  it('shows the ant at its start before its first choice', () => {
    const start = at(circle5(2), params(), [0.1, 0.1, 0.1, 0.1, 0.1, 0.1], 4, 'a2', 0);
    const so = { ...start.so, current: { ant: 2, path: [1] } };
    expect(stepView({ ...start, so })).toMatchObject({ kind: 'ant', title: 'Ant 2 of 2', note: 'starts at city 2' });
  });
});

describe('a choice on a grid', () => {
  const grid: AcoGridSetup = { problem: 'grid', function: 'two-peaks', values: 8, ants: 1, tau0: 1 };
  it('names the variable, keeps the seven most likely values and sums the rest', () => {
    const view = stepView(at(grid, params(), [0.3, 0.9], 1, 'a1', 1));
    if (view.kind !== 'choice') throw new Error('not a choice');
    expect(view.title).toBe('Ant 1: which value of x?');
    expect(view.note).toBe('choice 1 of 2');
    // eight equal values: the first seven by value order, and one more
    expect(view.rows).toHaveLength(7);
    expect(view.rows.find((r) => r.chosen)!.label).toBe('−2.14');
    expect(view.more).toBe('and 1 more, together p = 0.125');
    expect(view.outcome).toBe("u = 0.300 falls in x = −2.14's share (0.250 to 0.375, counting in value order): the 3rd most likely.");
  });
  it('adds the chosen value to the seven most likely when it is not among them', () => {
    const { state } = acoAlgorithm.start(grid, scripted());
    const before = { ...state, tau: [2, 2, 2, 2, 2, 2, 2, 1, ...Array(8).fill(1)] };
    const { events } = acoAlgorithm.step(before, grid, params(), scripted(0.99, 0.5));
    const so = replayIteration(grid, before, events.slice(0, 1));
    const view = stepView({ setup: grid, params: params(), cycle: 1, before, after: before, so, stage: 'a1', micro: 1, deposits: [] });
    if (view.kind !== 'choice') throw new Error('not a choice');
    expect(view.rows).toHaveLength(8);
    expect(view.rows.at(-1)).toMatchObject({ label: '5.00', chosen: true, p: '0.067' });
    expect(view.more).toBeNull();
  });
  it('after y, says where the ant landed', () => {
    const view = stepView(at(grid, params(), [0.3, 0.9], 2, 'a1', 2));
    if (view.kind !== 'choice') throw new Error('not a choice');
    expect(view.title).toBe('Ant 1: which value of y?');
    expect(view.after).toMatch(/^The ant lands on \(−2\.14, 5\.00\): fitness [\d.e−-]+, q = 0\.\d{3}\.$/);
  });
});

describe('a very unlikely choice', () => {
  it('writes the share with as many decimals as it takes to tell its ends apart', () => {
    // with β = 12 the far cities 3 and 4 are each about 0.0028 of the choice from city 1
    const view = stepView(at(circle5(1), params({ beta: 12 }), [0.9995, 0.1, 0.1], 1, 'a1', 1));
    if (view.kind !== 'choice') throw new Error('not a choice');
    expect(view.outcome).toMatch(/^u = 0\.9995 falls in city 5's share \(0\.\d{4} to 1\.0000, counting in city order\)/);
    const tiny4 = stepView(at(circle5(1), params({ beta: 40 }), [0.1, 0.1, 0.1], 1, 'a1', 1));
    if (tiny4.kind !== 'choice') throw new Error('not a choice');
    expect(tiny4.rows.map((r) => r.p)).toEqual(['0.500', '0.500', '< 0.001', '< 0.001']);
  });
});

describe('evaporation, the deposits and the clamp', () => {
  it('evaporation: the formula and the largest and total values before and after', () => {
    const view = stepView(at(circle5(1), params(), [0.1, 0.1, 0.1], 5, 'evaporate', 0));
    expect(view).toMatchObject({ kind: 'evaporate', note: 'ρ = 0.5', formula: 'τ ← (1 − ρ) · τ = 0.5 · τ, on every road', boxes: [['largest τ', '1.00 → 0.500'], ['all the pheromone', '10.00 → 5.00']] });
  });

  it('a deposit: the rule, every deposit of the iteration with this one marked, and the sum written out', () => {
    const view = stepView(at(circle5(2), params({ rule: 'ranked', ranked: 1 }), [0.1, 0.1, 0.1, 0.4, 0.1, 0.1], 10, 'deposit', 1));
    if (view.kind !== 'deposit') throw new Error('not a deposit');
    expect(view.rule).toBe('The best ant of the iteration adds Q / L, and the best so far 2 times that (n best, ranked).');
    expect(view.rows.map((r) => [r.who, r.weight, r.state])).toEqual([['best so far (iteration 1, ant 1)', '2', 'now'], ['ant 1 (1st)', '1', 'later']]);
    expect(view.title).toBe('Deposit: the best so far');
    expect(view.note).toBe('n best, ranked · 1 of 2');
    expect(view.outcome).toBe(`2 × Q / L = 2 × 1 / ${(5 * a).toFixed(1)} = ${tiny(2 / (5 * a))}, added to each of its 5 roads (both ways).`);
  });

  it('entering the deposit lists what is to come', () => {
    const view = stepView(at(circle5(1), params(), [0.1, 0.1, 0.1], 5, 'deposit', 0));
    expect(view).toMatchObject({ kind: 'deposit', title: 'The deposit', note: 'All ants · 1 to make', outcome: null });
  });

  it('the clamp: τmax and τmin written out, and how many values moved', () => {
    const view = stepView(at(circle5(1, 10), params({ bounds: true }), [0.1, 0.1, 0.1], 7, 'deposit', 2));
    expect(view).toMatchObject({ kind: 'clamp', boxes: [['raised to τmin', '0'], ['lowered to τmax', '20']] });
    if (view.kind !== 'clamp') throw new Error('not the clamp');
    expect(view.formula).toEqual([`τmax = Q / (ρ · L_best) = 1 / (0.5 × ${(5 * a).toFixed(1)}) = ${tiny(1 / (2.5 * a))}`, `τmin = τmax / (2 × 5) = ${tiny(1 / (25 * a))}`]);
  });
});

describe('the start of the run', () => {
  it('says what every iteration does', () => {
    const { state } = acoAlgorithm.start(circle5(7), scripted());
    const view = stepView({ setup: circle5(7), params: params({ rule: 'elitist' }), cycle: 0, before: state, after: state, so: replayIteration(circle5(7), state, []), stage: 'setup', micro: 0, deposits: [] });
    expect(view.kind).toBe('start');
    if (view.kind !== 'start') throw new Error('not the start');
    expect(view.lines[1]).toBe('Each iteration, 7 ants each build a tour from the pheromone, ant k starting at city k (wrapping round). The pheromone does not change while they build.');
    expect(view.lines[2]).toBe('Then it evaporates (every τ × (1 − ρ) = × 0.5) and the chosen tours deposit. Every ant adds Q / L, and the best so far adds e = 5 times that (Elitist).');
  });
});

describe('numbers of any size', () => {
  it('are written with thousands, two decimals, three figures or a power of ten', () => {
    expect([1234.5, 12.3456, 0.0036412, 4.78e-8, 0].map(tiny)).toEqual(['1,235', '12.35', '0.00364', '4.78 × 10⁻⁸', '0']);
  });
  it('the ranked rule reads naturally for any n', () => {
    const rule = (ranked: number) => stepView(at(circle5(1), params({ rule: 'ranked', ranked }), [0.1, 0.1, 0.1], 5, 'deposit', 0));
    expect((rule(2) as { rule: string }).rule).toBe('The 2 best ants of the iteration add 2 and 1 times Q / L, and the best so far 3 times (n best, ranked).');
    expect((rule(6) as { rule: string }).rule).toBe('The 6 best ants of the iteration add 6, 5, …, 1 times Q / L, and the best so far 7 times (n best, ranked).');
  });
});
