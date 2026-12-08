import { describe, expect, test } from 'vitest';
import { annealAlgorithm, annealDefaults, dinoPoints, distanceToShape, replayBlock, targetOf, type AnnealEvent } from '../../engine';
import { createRun } from '../../run';
import { saurusScale, saurusView } from './saurus-model';

const setup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] } as const;
const run = createRun(annealAlgorithm, { setup, params: annealDefaults(setup).params, seed: 1 });
run.forwardCycle();
const events = run.events(1);
const view = (count: number) => saurusView(setup, replayBlock(setup, run.snapshot(0).state, events.slice(0, count)));
/** The first move refused by the statistics, as the number of its events up to its end. */
const refused = (() => {
  const k = events.findIndex((e: AnnealEvent) => 'phase' in e && e.phase === 'apply' && e.outcome === 'stats');
  return k + 1;
})();

describe('the data on screen', () => {
  test("shows the points, the target and the five statistics as the dinosaur's", () => {
    const v = view(0);
    expect(v.points).toEqual(dinoPoints);
    expect(v.target).toEqual(targetOf(setup));
    expect(v.selected).toBeUndefined();
    expect(v.cards.map((c) => [c.name, c.text, c.same, c.hit])).toEqual([
      ['mean of x', '54.26', true, false],
      ['mean of y', '47.83', true, false],
      ['spread of x (sd)', '16.76', true, false],
      ['spread of y (sd)', '26.93', true, false],
      ['correlation', '−0.06', true, false],
    ]);
    const average = dinoPoints.reduce((s, p) => s + distanceToShape(p, targetOf(setup)).distance, 0) / 142;
    expect(v.average).toBe(average.toFixed(3));
  });

  test('marks the point being moved and its way to the shape', () => {
    const proposed = view(1);
    const event = events[0]!;
    if (!('phase' in event) || event.phase !== 'propose' || event.proposal.kind !== 'point') throw new Error('no proposal');
    expect(proposed.selected).toEqual({ at: event.proposal.from, nearest: distanceToShape(event.proposal.from, targetOf(setup)).at });
    // the move is applied only at its end
    const whole = view(4);
    const apply = events[3]!;
    const taken = 'phase' in apply && apply.phase === 'apply' && ['better', 'equal', 'worse'].includes(apply.outcome);
    expect(whole.selected!.at).toEqual(taken ? event.proposal.to : event.proposal.from);
  });

  test('flags the statistic that stopped a move, once that is known', () => {
    expect(refused).toBeGreaterThan(0);
    const before = view(refused - 3); // proposed only
    expect(before.cards.some((c) => c.hit)).toBe(false);
    const after = view(refused);
    expect(after.cards.some((c) => c.hit)).toBe(true);
    expect(after.cards.every((c) => c.same)).toBe(true); // the points themselves did not change
  });
});

describe('the label over a statistic', () => {
  test('is its name, and on a statistic the move would change a short line that says so', () => {
    expect(view(0).cards.map((c) => c.label)).toEqual(view(0).cards.map((c) => c.name));
    const cards = view(refused).cards;
    expect(cards.some((c) => c.hit)).toBe(true);
    const short = ['mean x', 'mean y', 'sd x', 'sd y', 'corr.'];
    cards.forEach((c, k) => expect(c.label).toBe(c.hit ? `${short[k]} would change` : c.name));
  });
});

describe('the shape of the picture', () => {
  const plot = saurusScale(650);
  /** How wide a set of places is on screen for each unit of its height. */
  const proportion = (places: readonly (readonly [number, number])[]) => {
    const xs = places.map(([x]) => plot.x(x));
    const ys = places.map(([, y]) => plot.y(y));
    return (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
  };
  const ends = (target: 'circle' | 'star') => targetOf({ ...setup, target }).flatMap(([a, b, c, d]) => [[a, b], [c, d]] as const);

  test('is wide enough that the fitted shapes keep their proportions', () => {
    expect(plot.height).toBe(405);
    expect(proportion(ends('circle'))).toBeCloseTo(1, 1);
    // a five-pointed star standing on two points is a little wider than tall
    expect(proportion(ends('star'))).toBeCloseTo(1.05, 1);
    expect(proportion(dinoPoints)).toBeGreaterThan(1.2);
  });

  test('covers the whole square the points may move in', () => {
    expect([plot.x(-9), plot.x(109), plot.y(-9), plot.y(109)]).toEqual([0, 650, 405, 0]);
  });

  test('tells where in the data a place on screen is', () => {
    const [x, y] = plot.back(plot.x(31), plot.y(77));
    expect(x).toBeCloseTo(31, 9);
    expect(y).toBeCloseTo(77, 9);
  });
});
