import { describe, expect, test } from 'vitest';
import { psoAlgorithm, psoDefaults, psoSetupOf, type PsoState } from '../../engine';
import { createRun } from '../../run';
import { nearestIteration, timeView } from './time-model';

const runOf = (fn: 'two-peaks' | 'himmelblau', iterations: number) => {
  const setup = psoSetupOf(fn);
  const run = createRun(psoAlgorithm, { setup, params: psoDefaults(setup).params, seed: 3 });
  for (let k = 0; k < iterations; k++) run.forwardCycle();
  return { setup, run, state: (k: number) => run.snapshot(k).state as PsoState };
};

describe('the f chart', () => {
  test('best so far, mean now and mean personal best, as f, one point an iteration up to the cursor', () => {
    const { setup, state } = runOf('two-peaks', 6);
    const view = timeView(setup, { state, last: 6, cycle: 4, atEnd: true, limit: 100 });
    expect(view.label).toBe('f · higher is better');
    expect(view.total).toBe(100);
    expect(view.best.map(([k]) => k)).toEqual([0, 1, 2, 3, 4]);
    expect(view.best[4]).toEqual([4, state(4).best.fitness]);
    expect(view.meanNow[2]).toEqual([2, state(2).meanNow]);
    expect(view.meanBest[3]).toEqual([3, state(3).meanBest]);
    // two peaks: the higher top is f = 1 at (3, 3)
    expect(view.optimum.label).toBe('optimum 1');
    // 1.0003: the broad hill adds a little to the high peak
    expect(view.optimum.value).toBeCloseTo(1, 3);
    expect(view.low).toBeLessThanOrEqual(Math.min(...view.meanNow.map(([, v]) => v)));
    expect(view.high).toBe(view.optimum.value);
  });

  test('mid-iteration, the chart stops at the last finished iteration and the cursor stands between', () => {
    const { setup, state } = runOf('two-peaks', 6);
    const view = timeView(setup, { state, last: 6, cycle: 4, atEnd: false, limit: 100 });
    expect(view.best.at(-1)![0]).toBe(3);
    expect(view.at).toBe(3.5);
  });

  test('where f is minimised the chart shows f, not the fitness, and says lower is better', () => {
    const { setup, state } = runOf('himmelblau', 3);
    const view = timeView(setup, { state, last: 3, cycle: 3, atEnd: true, limit: 100 });
    expect(view.label).toBe('f · lower is better');
    expect(view.best[3]).toEqual([3, -state(3).best.fitness]);
    expect(view.meanBest[0]).toEqual([0, -state(0).meanBest]);
    expect(view.optimum.label).toBe('optimum 0');
    expect(view.optimum.value).toBeCloseTo(0, 9);
    expect(view.low).toBe(view.optimum.value);
  });

  test('an iteration with every particle outside leaves a gap in mean now', () => {
    const { setup, state } = runOf('two-peaks', 2);
    const outside = (k: number): PsoState => (k === 1 ? { ...state(1), meanNow: null } : state(k));
    const view = timeView(setup, { state: outside, last: 2, cycle: 2, atEnd: true, limit: 100 });
    expect(view.meanNow.map(([k]) => k)).toEqual([0, 2]);
  });
});

describe('the distance chart', () => {
  test('spread and mean speed, from 0', () => {
    const { setup, state } = runOf('two-peaks', 5);
    const view = timeView(setup, { state, last: 5, cycle: 5, atEnd: true, limit: 100 });
    expect(view.spread[5]).toEqual([5, state(5).spread]);
    expect(view.speed[1]).toEqual([1, state(1).speed]);
    expect(view.distanceHigh).toBe(Math.max(...[0, 1, 2, 3, 4, 5].flatMap((k) => [state(k).spread, state(k).speed])));
  });
});

describe('the pictures', () => {
  test('iterations 1, 5, 10, 25 and the last seen, each with the particles’ places then', () => {
    const { setup, state } = runOf('two-peaks', 30);
    const view = timeView(setup, { state, last: 30, cycle: 10, atEnd: true, limit: 100 });
    expect(view.pictures.map((p) => p.iteration)).toEqual([1, 5, 10, 25, 30]);
    expect(view.pictures.map((p) => p.current)).toEqual([false, false, true, false, false]);
    expect(view.pictures[1]!.places).toEqual(state(5).x);
    expect(view.pictures[1]!.caption).toBe('iteration 5');
    expect(view.pictures[1]!.value).toBe(`spread ${Number(state(5).spread.toPrecision(3))}`);
  });

  test('the start is a picture of its own, and an iteration not yet finished is not shown', () => {
    const { setup, state } = runOf('two-peaks', 7);
    expect(timeView(setup, { state, last: 0, cycle: 0, atEnd: true, limit: 100 }).pictures.map((p) => [p.iteration, p.caption])).toEqual([[0, 'the start']]);
    // in the middle of iteration 7, its end has not been seen yet
    expect(timeView(setup, { state, last: 7, cycle: 7, atEnd: false, limit: 100 }).pictures.map((p) => p.iteration)).toEqual([1, 5, 6]);
    expect(timeView(setup, { state, last: 7, cycle: 7, atEnd: true, limit: 100 }).pictures.map((p) => p.iteration)).toEqual([1, 5, 7]);
    // inside iteration 5, its end is not yet seen, and a mark is not shown twice
    expect(timeView(setup, { state, last: 5, cycle: 5, atEnd: false, limit: 100 }).pictures.map((p) => p.iteration)).toEqual([1, 4]);
    expect(timeView(setup, { state, last: 5, cycle: 5, atEnd: true, limit: 100 }).pictures.map((p) => p.iteration)).toEqual([1, 5]);
  });

  test('back inside an iteration seen before: its picture is shown, but it is not where the cursor stands', () => {
    const { setup, state } = runOf('two-peaks', 7);
    const view = timeView(setup, { state, last: 7, cycle: 5, atEnd: false, limit: 100 });
    expect(view.pictures.map((p) => [p.iteration, p.current])).toEqual([
      [1, false],
      [5, false],
      [7, false],
    ]);
  });
});

test('a click goes to the nearest iteration recorded', () => {
  expect(nearestIteration(3.4, 10)).toBe(3);
  expect(nearestIteration(3.6, 10)).toBe(4);
  expect(nearestIteration(-2, 10)).toBe(0);
  expect(nearestIteration(55, 10)).toBe(10);
});
