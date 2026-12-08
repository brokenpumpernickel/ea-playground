import { describe, expect, it } from 'vitest';
import { createRun } from '../../run';
import { createRng } from '../../run/rng';
import { annealAlgorithm, annealDefaults, replayBlock, walkerOf, type AnnealEvent, type AnnealSetup, type StatisticsEvent } from './annealing';
import { dinoLicence, dinoPoints } from './dino';
import { cutToTwo, distanceToShape, fitToStatistics, shapeIds, shapeSegments, spreadAlong, statisticsOf, targetOf, type Statistics } from './shapes';
import type { XY } from './walk';

const saurus = (over: Partial<Extract<AnnealSetup, { problem: 'datasaurus' }>> = {}): Extract<AnnealSetup, { problem: 'datasaurus' }> => ({
  problem: 'datasaurus',
  target: 'star',
  start: 'dino',
  fit: true,
  drawing: [],
  ...over,
});
const wanted = [54.26, 47.83, 16.76, 26.93, -0.06];
const read = (points: readonly XY[]) => statisticsOf(points).map(cutToTwo);
const pointsOf = (solution: { kind: string; points?: readonly XY[] }) => solution.points!;
const five = (stats: Statistics) => [...stats];

describe('the dinosaur and its statistics', () => {
  it('is 142 points with its licence', () => {
    expect(dinoPoints).toHaveLength(142);
    expect(dinoPoints[0]).toEqual([55.3846, 97.1795]);
    expect(dinoLicence).toMatch(/^MIT License\. Copyright \(c\) 2022 datasauRus authors Permission is hereby granted/);
    expect(dinoLicence).toMatch(/shall be included in all copies/);
  });

  it('reads as the paper prints it: two decimals, further digits cut off', () => {
    expect(read(dinoPoints)).toEqual(wanted);
    expect(cutToTwo(-0.0644)).toBe(-0.06);
    expect(cutToTwo(47.8399)).toBe(47.83);
  });

  it('measures a spread with n − 1', () => {
    expect(five(statisticsOf([[0, 0], [2, 2]]))).toEqual([1, 1, Math.SQRT2, Math.SQRT2, expect.closeTo(1, 12)]);
  });
});

describe('target shapes', () => {
  it('measures the distance to the nearest part of a shape', () => {
    const shape = [[0, 0, 10, 0], [20, 5, 20, 5]] as const;
    expect(distanceToShape([5, 3], shape)).toMatchObject({ distance: 3, at: [5, 0] });
    expect(distanceToShape([13, 4], shape)).toMatchObject({ distance: 5, at: [10, 0] }); // beyond the end of the line
    expect(distanceToShape([20, 8], shape)).toMatchObject({ distance: 3, at: [20, 5] }); // a dot
  });

  it('spreads points evenly along a shape, a dot counting as one', () => {
    expect(spreadAlong([[0, 0, 4, 0], [9, 9, 9, 9]])).toEqual([[0.5, 0], [1.5, 0], [2.5, 0], [3.5, 0], [9, 9]]);
  });

  it('moves and stretches a shape to the means and spreads of the data, without turning it', () => {
    const fitted = fitToStatistics([[0, 0, 4, 0], [0, 2, 4, 2]], [10, 20, 3, 4, 0]);
    const stats = statisticsOf(spreadAlong(fitted));
    expect(fitted[0]![1]).toBe(fitted[0]![3]); // a level line stays level
    [10, 20].forEach((v, k) => expect(stats[k]).toBeCloseTo(v, 6));
    // the evenness of the spread along the new lengths shifts the standard deviations a little
    expect(stats[2]).toBeCloseTo(3, 0);
    expect(stats[3]).toBeCloseTo(4, 0);
    // one level line has no spread in y to stretch: it goes to the mean
    expect(fitToStatistics([[0, 7, 4, 7]], [10, 20, 3, 4, 0])[0]![1]).toBe(20);
  });

  it("offers the paper's eleven shapes, each fitted inside the picture", () => {
    expect(shapeIds).toHaveLength(11);
    for (const id of shapeIds) {
      const target = targetOf(saurus({ target: id }));
      const values = target.flatMap((s) => [...s]);
      expect(Math.min(...values), id).toBeGreaterThanOrEqual(-9);
      expect(Math.max(...values), id).toBeLessThanOrEqual(109);
      const stats = statisticsOf(spreadAlong(target));
      // the goal's own statistics are only roughly the data's: the points need not spread evenly along it
      stats.slice(0, 4).forEach((v, k) => expect(Math.abs(v - [54.26, 47.83, 16.76, 26.93][k]!), `${id} statistic ${k}`).toBeLessThan(2));
    }
    expect(targetOf(saurus())[0]![0]).toBeCloseTo(54.26327, 4); // the star's top is above the mean
    expect(targetOf(saurus())[0]![1]).toBeCloseTo(101.77256, 4);
  });

  it('takes a drawing as strokes, fitted or as drawn', () => {
    const drawing: XY[][] = [[[10, 10], [20, 10], [20, 20]], [[40, 40]]];
    expect(targetOf(saurus({ target: 'drawing', drawing, fit: false }))).toEqual([[10, 10, 20, 10], [20, 10, 20, 20], [40, 40, 40, 40]]);
    const fitted = targetOf(saurus({ target: 'drawing', drawing }));
    expect(Math.abs(statisticsOf(spreadAlong(fitted))[0] - 54.26)).toBeLessThan(2);
    // nothing drawn yet: the middle of the data
    expect(targetOf(saurus({ target: 'drawing' }))[0]![0]).toBeCloseTo(54.263, 3);
    expect(shapeSegments('x')).toEqual([[20, 10, 80, 90], [20, 90, 80, 10]]);
  });
});

describe('annealing the Datasaurus', () => {
  const run = (setup = saurus(), over = {}, seed = 1) => createRun(annealAlgorithm, { setup, params: { ...annealDefaults(setup).params, ...over }, seed });
  const statisticsEvents = (events: readonly AnnealEvent[]) => events.filter((e): e is StatisticsEvent => 'phase' in e && e.phase === 'statistics');

  it("starts on the paper's rule", () => {
    const { params, seed } = annealDefaults(saurus());
    expect(seed).toBe(1);
    expect(params).toMatchObject({ rule: 'fixed', movesPerBlock: 1000, step: 0.1, stop: { generationLimit: 300 } });
    expect(params.cooling).toEqual({ metropolis: { curve: 'geometric', start: 2, end: 0.005 }, fixed: { curve: 'smooth', start: 0.4, end: 0.01 } });
  });

  it('has a statistics phase in every move, looked at only when the rule passes the move', () => {
    const r = run(saurus(), { movesPerBlock: 200 });
    r.forwardCycle();
    expect(r.layout(1)[0]).toEqual({ stage: 'm1', micros: 3 });
    const events = r.events(1);
    expect(events.slice(0, 4).map((e) => ('phase' in e ? e.phase : ''))).toEqual(['propose', 'judge', 'statistics', 'apply']);
    for (let k = 0; k < events.length; k += 4) {
      const [, judge, statistics, apply] = events.slice(k, k + 4) as [AnnealEvent, Extract<AnnealEvent, { phase: 'judge' }>, StatisticsEvent, Extract<AnnealEvent, { phase: 'apply' }>];
      expect(statistics.checked).toBe(judge.passed);
      if (!judge.passed) expect(apply.outcome).toBe('refused');
      else expect(apply.outcome === 'stats').toBe(statistics.changed!.some(Boolean));
    }
    const checked = statisticsEvents(events);
    expect(checked.some((e) => !e.checked && e.after === null)).toBe(true);
    expect(checked.some((e) => e.changed?.some(Boolean))).toBe(true);
    expect(five(checked[0]!.before).map(cutToTwo)).toEqual(wanted);
  });

  it('shows each move the statistics the points have then, not those of the start', () => {
    const r = run(saurus(), { movesPerBlock: 200 });
    r.forwardCycle();
    const events = r.events(1);
    const upTo = events.slice(0, events.length - 4);
    const points = pointsOf(replayBlock(r.setup, r.snapshot(0).state, upTo).solution);
    expect(points).not.toEqual(dinoPoints);
    const last = statisticsEvents(events).at(-1)!;
    statisticsOf(points).forEach((v, k) => expect(last.before[k]).toBeCloseTo(v, 10));
  });

  it('moves one point a small step and judges its distance to the target', () => {
    const r = run();
    r.forwardCycle();
    const [propose, judge] = r.events(1) as [Extract<AnnealEvent, { phase: 'propose' }>, Extract<AnnealEvent, { phase: 'judge' }>];
    if (propose.proposal.kind !== 'point') throw new Error('not a point move');
    expect(propose.proposal.from).toEqual(dinoPoints[propose.proposal.index]);
    expect(Math.hypot(propose.proposal.to[0] - propose.proposal.from[0], propose.proposal.to[1] - propose.proposal.from[1])).toBeLessThan(0.5);
    const target = targetOf(saurus());
    expect(judge.before).toBe(distanceToShape(propose.proposal.from, target).distance);
    expect(judge.after).toBe(distanceToShape(propose.proposal.to, target).distance);
    expect(judge.delta).toBe(judge.after - judge.before);
  });

  it('never lets a point leave the picture', () => {
    const r = run(saurus(), { step: 60, rule: 'fixed', movesPerBlock: 500 });
    r.forwardCycle();
    for (const e of r.events(1)) {
      if ('phase' in e && e.phase === 'propose' && e.proposal.kind === 'point') {
        for (const v of e.proposal.to) expect(v >= -9 && v <= 109).toBe(true);
      }
    }
  });

  // reference values from the mock's own implementation, which draws the same numbers in the same order
  it('makes the same run as the mock did', () => {
    const star = run();
    for (let k = 0; k < 3; k++) star.forwardCycle();
    const state = star.snapshot(3).state;
    expect(state.value).toBeCloseTo(6.047528728, 7);
    expect(pointsOf(state.solution)[0]![0]).toBeCloseTo(55.34583925821838, 9);
    expect(pointsOf(state.solution)[0]![1]).toBeCloseTo(97.77849438765367, 9);
    const circle = run(saurus({ target: 'circle' }), { rule: 'metropolis' });
    for (let k = 0; k < 3; k++) circle.forwardCycle();
    expect(circle.snapshot(3).state.value).toBeCloseTo(8.297298355, 7);
    const total = (r: typeof star) => [1, 2, 3].reduce((sum, k) => { const t = r.snapshot(k).state.tally; return [sum[0]! + t.better + t.equal, sum[1]! + t.worse, sum[2]! + t.refused, sum[3]! + t.stats]; }, [0, 0, 0, 0]);
    // the tally of the third block
    const t = state.tally;
    expect([t.better + t.equal, t.worse, t.refused, t.stats]).toEqual([371, 163, 304, 162]);
    const c = circle.snapshot(3).state.tally;
    expect([c.better + c.equal, c.worse, c.refused, c.stats]).toEqual([393, 395, 14, 198]);
    expect(total(star).reduce((a, b) => a + b)).toBe(3000);
  });

  it('keeps the five statistics at every block, under every rule', () => {
    for (const rule of ['metropolis', 'fixed', 'greedy'] as const) {
      const r = run(saurus({ target: 'x' }), { rule, step: 1 });
      for (let k = 1; k <= 20; k++) {
        r.forwardCycle();
        expect(read(pointsOf(r.snapshot(k).state.solution)), `${rule} block ${k}`).toEqual(wanted);
      }
      expect(r.snapshot(20).state.value).toBeLessThan(r.snapshot(0).state.value);
    }
  });

  it('can start from a plain cloud with the same statistics', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { state } = annealAlgorithm.start(saurus({ start: 'cloud' }), createRng(seed));
      const points = pointsOf(state.solution);
      expect(points).toHaveLength(142);
      expect(read(points), `seed ${seed}`).toEqual(wanted);
      expect(points.every(([x, y]) => x >= -9 && x <= 109 && y >= -9 && y <= 109)).toBe(true);
    }
    const a = annealAlgorithm.start(saurus({ start: 'cloud' }), createRng(1)).state;
    const b = annealAlgorithm.start(saurus({ start: 'cloud' }), createRng(2)).state;
    expect(a.solution).not.toEqual(b.solution);
  });

  it('replays a block, and keeps its best', () => {
    const r = run(saurus(), { movesPerBlock: 100 });
    for (let k = 0; k < 3; k++) r.forwardCycle();
    const replayed = replayBlock(r.setup, r.snapshot(2).state, r.events(3));
    expect(replayed.solution).toEqual(r.snapshot(3).state.solution);
    expect(replayed.value).toBeCloseTo(r.snapshot(3).state.value, 9);
    expect(replayed.tally).toEqual(r.snapshot(3).state.tally);
    const part = replayBlock(r.setup, r.snapshot(2).state, r.events(3).slice(0, 3));
    expect(part.last).toMatchObject({ statistics: { phase: 'statistics' } });
    expect(part.last!.apply).toBeUndefined();
  });

  it('needs a reset to change the target, the drawing, the fitting or the start', () => {
    const differences = (a: AnnealSetup, b: AnnealSetup) => annealAlgorithm.setupDifferences(a, b);
    expect(differences(saurus(), saurus())).toEqual([]);
    expect(differences(saurus(), saurus({ target: 'x' }))).toEqual(['target']);
    expect(differences(saurus(), saurus({ start: 'cloud' }))).toEqual(['start']);
    const drawn = saurus({ target: 'drawing', drawing: [[[1, 1], [2, 2]]] });
    expect(differences(drawn, { ...drawn, drawing: [[[1, 1], [3, 3]]] })).toEqual(['drawing']);
    expect(differences(drawn, { ...drawn, fit: false })).toEqual(['fit']);
    // a drawing kept aside does not matter while a ready shape is the target
    expect(differences(saurus(), saurus({ drawing: [[[1, 1]]], fit: false }))).toEqual([]);
  });

  it('opens a walk whose value is the average distance', () => {
    const walk = walkerOf(saurus()).open({ kind: 'points', points: dinoPoints });
    const target = targetOf(saurus());
    const average = dinoPoints.reduce((sum, p) => sum + distanceToShape(p, target).distance, 0) / 142;
    expect(walk.value).toBeCloseTo(average, 10);
    expect(walk.cost).toBe(walk.value);
  });
});
