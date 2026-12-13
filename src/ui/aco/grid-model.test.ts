import { describe, expect, it } from 'vitest';
import { acoAlgorithm, replayIteration, type AcoGridSetup, type AcoParams } from '../../engine';
import type { Rng } from '../../run/rng';
import { gridView, landingChances } from './grid-model';

const scripted = (...values: number[]): Rng => ({
  next() {
    const value = values.shift();
    if (value === undefined) throw new Error('drew more numbers than expected');
    return value;
  },
});
const grid: AcoGridSetup = { problem: 'grid', function: 'two-peaks', values: 5, ants: 2, tau0: 1 };
const params = (over: Partial<AcoParams> = {}): AcoParams => ({ alpha: 1, beta: 2, rho: 0.5, q: 1, rule: 'all', elite: 5, ranked: 6, bounds: false, stop: { generationLimit: 10, atOptimum: false }, ...over });
// ant 1 lands on (1, 4), ant 2 on (3, 0)
const draws = [0.3, 0.9, 0.7, 0.1];
const iteration = (p: AcoParams = params()) => {
  const { state: before } = acoAlgorithm.start(grid, scripted());
  const { state: after, events } = acoAlgorithm.step(before, grid, p, scripted(...draws));
  return { before, after, events };
};

describe('the grid', () => {
  it('colours every point by q, the best point 1 and the worst 0', () => {
    const { before } = iteration();
    const view = gridView({ setup: grid, params: params(), before, so: replayIteration(grid, before, []), building: false }, 1);
    expect(view.n).toBe(5);
    expect(view.q[1]![1]).toBe(1);
    expect(view.q[4]![4]).toBe(0);
    expect(view.ants).toEqual([]);
    expect(view.best).toBeNull();
    expect(view.rows[0].map((bar) => bar.share)).toEqual([1, 1, 1, 1, 1]);
  });

  it('while an ant chooses: its x alone, then its point; the ants before it as points', () => {
    const { before, events } = iteration();
    const xOnly = gridView({ setup: grid, params: params(), before, so: replayIteration(grid, before, events.slice(0, 1)), building: true }, 1);
    expect(xOnly.current).toEqual({ x: 1, y: null });
    expect(xOnly.rows[0][1]!.pick).toBe(true);
    expect(xOnly.rows[1].some((bar) => bar.pick)).toBe(false);
    const second = gridView({ setup: grid, params: params(), before, so: replayIteration(grid, before, events.slice(0, 3)), building: true }, 1);
    expect(second.ants).toEqual([[1, 4]]);
    expect(second.current).toEqual({ x: 3, y: null });
  });

  it('during a deposit: the depositing point, its two bars, and the pheromone as it stands', () => {
    const { before, events } = iteration();
    const so = replayIteration(grid, before, events.slice(0, 6));
    const view = gridView({ setup: grid, params: params(), before, so, building: false }, 1);
    expect(view.depositing).toEqual([1, 4]);
    expect(view.rows[0].filter((bar) => bar.deposit).map((bar) => bar.index)).toEqual([1]);
    expect(view.rows[1].filter((bar) => bar.deposit).map((bar) => bar.index)).toEqual([4]);
    expect(view.rows[0][0]!.share).toBe(0.5);
    expect(view.rows[0][1]!.share).toBeGreaterThan(0.5);
    // the better of the two is the best so far
    expect(view.best).toEqual(so.ants[0]!.value > so.ants[1]!.value ? [1, 4] : [3, 0]);
  });

  it('marks values held at a bound after the clamp', () => {
    const { before, events } = iteration(params({ bounds: true }));
    const so = replayIteration(grid, before, events);
    const view = gridView({ setup: grid, params: params({ bounds: true }), before, so, building: false }, 1);
    // every value was 0.5 or more after evaporation, far above τmax unless a deposit is large: all at a bound
    const held = [...view.rows[0], ...view.rows[1]].filter((bar) => bar.bound).length;
    expect(held).toBe(10);
  });
});

describe('where the next ants land', () => {
  it('is p(x) · p(y) from the pheromone as it stands, with each point’s share of the most likely', () => {
    const { before } = iteration();
    const tau = [1, 1, 2, 1, 4, 1, 3, 1, 1, 1];
    const so = { ...replayIteration(grid, before, []), tau };
    const chances = landingChances({ setup: grid, params: params(), so });
    expect(chances).toHaveLength(25);
    const at = (x: number, y: number) => chances.find((c) => c.x === x && c.y === y)!;
    expect(at(4, 1).p).toBeCloseTo((4 / 9) * (3 / 7), 12);
    expect(at(4, 1).share).toBe(1);
    expect(at(0, 0).share).toBeCloseTo((1 / 9) * (1 / 7) / ((4 / 9) * (3 / 7)), 12);
    expect(chances.reduce((s, c) => s + c.p, 0)).toBeCloseTo(1, 12);
  });
});
