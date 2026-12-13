import { describe, expect, it } from 'vitest';
import { acoAlgorithm, acoSetupOf, type AcoParams, type AcoSetup, type AcoState } from '../../engine';
import { createRun } from '../../run';
import { lambdaChart, pictureIterations, valueChart, type ChartBox } from './time-model';

const box: ChartBox = { width: 1100, height: 200, left: 100, right: 0, top: 0, bottom: 0 };
const params = (over: Partial<AcoParams> = {}): AcoParams => ({ alpha: 1, beta: 2, rho: 0.5, q: 1, rule: 'all', elite: 5, ranked: 6, bounds: false, stop: { generationLimit: 10, atOptimum: false }, ...over });
const statesOf = (setup: AcoSetup, p: AcoParams, iterations: number): AcoState[] => {
  const run = createRun(acoAlgorithm, { setup, params: p, seed: 1 });
  for (let k = 0; k < iterations; k++) run.forwardCycle();
  return Array.from({ length: run.lastCycle + 1 }, (_, k) => run.snapshot(k).state);
};
const points = (d: string) => d.split(/[ML]/).filter(Boolean).map((p) => p.split(' ').map(Number));

describe('the small pictures', () => {
  it('are of iterations 1, 5, 10, 25 and the last, as far as the run has gone', () => {
    expect(pictureIterations(0)).toEqual([]);
    expect(pictureIterations(1)).toEqual([1]);
    expect(pictureIterations(7)).toEqual([1, 5, 7]);
    expect(pictureIterations(10)).toEqual([1, 5, 10]);
    expect(pictureIterations(100)).toEqual([1, 5, 10, 25, 100]);
  });
});

describe('the value chart', () => {
  const burma = acoSetupOf('tsp', { instance: 'burma14', n: 14, seed: 1 });
  it('has a point per recorded iteration, each iteration in the middle of its own tenth of the width', () => {
    const chart = valueChart(burma, statesOf(burma, params(), 4), 10, box);
    expect(chart.lines.map((l) => l.name)).toEqual(['best so far', 'iteration best', 'iteration mean']);
    expect(points(chart.lines[0]!.d).map(([x]) => x)).toEqual([150, 250, 350, 450]);
    expect([chart.x(1), chart.x(10)]).toEqual([150, 1050]);
    expect([chart.iterationAt(100), chart.iterationAt(290), chart.iterationAt(310), chart.iterationAt(1100), chart.iterationAt(0)]).toEqual([1, 2, 3, 10, 1]);
    expect(chart.title).toBe('tour length · shorter is better');
  });
  it('draws the nearest-neighbour tour and the optimum, with the best so far never above the iteration best', () => {
    const states = statesOf(burma, params(), 6);
    const chart = valueChart(burma, states, 10, box);
    expect(chart.references.map((r) => r.label)).toEqual(['nearest neighbour 3,841', 'optimum 3,323']);
    const [best, iteration, mean] = chart.lines.map((l) => points(l.d).map(([, y]) => y!));
    best!.forEach((y, k) => {
      expect(y).toBeGreaterThanOrEqual(iteration![k]! - 1e-9);
      expect(iteration![k]).toBeGreaterThanOrEqual(mean![k]! - 1e-9);
    });
    const optimum = chart.references[1]!.y;
    expect(Math.max(...best!)).toBeLessThanOrEqual(optimum + 1e-9);
  });
  it('on a grid, shows q against the best grid point, q = 1', () => {
    const grid = acoSetupOf('grid', 'two-peaks');
    const chart = valueChart(grid, statesOf(grid, params({ rho: 0.1 }), 3), 50, box);
    expect(chart.references).toEqual([{ label: 'best grid point, q = 1', y: expect.any(Number), kind: 'optimum' }]);
    expect(chart.title).toBe('q of the point · higher is better');
    expect(chart.ticks.map((t) => t.label)).toEqual(['0.00', '0.25', '0.50', '0.75', '1.00']);
    expect(chart.ticks.at(-1)!.y).toBeCloseTo(chart.references[0]!.y, 9);
  });
});

describe('the λ chart', () => {
  it('starts with every choice open, from iteration 0, and says what the floor means', () => {
    const burma = acoSetupOf('tsp', { instance: 'burma14', n: 14, seed: 1 });
    const chart = lambdaChart(burma, statesOf(burma, params(), 2), 10, box, false);
    expect(chart.ticks.map((t) => t.label)).toEqual(['13', '8', '2']);
    expect(points(chart.d).map(([x]) => x)).toEqual([100, 150, 250]);
    expect(points(chart.d)[0]![1]).toBeCloseTo(chart.ticks[0]!.y, 1);
    expect(chart.caption).toMatch(/^2 = settled on one tour · now \d+\.\d\d$/);
    const bounded = lambdaChart(burma, statesOf(burma, params({ bounds: true }), 2), 10, box, true);
    expect(chart.note).toBeNull();
    expect(bounded.caption).toMatch(/^2 = settled on one tour · now \d+\.\d\d$/);
    expect(bounded.note).toBe('The bounds keep a chance on every road.');
  });
  it('on a grid runs from all the values down to one', () => {
    const grid = acoSetupOf('grid', 'two-peaks');
    const chart = lambdaChart(grid, statesOf(grid, params({ rho: 0.1 }), 1), 50, box, false);
    expect(chart.ticks.map((t) => t.label)).toEqual(['41', '21', '1']);
    expect(chart.caption).toMatch(/^1 = settled on one point · now /);
  });
});
