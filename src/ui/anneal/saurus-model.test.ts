import { describe, expect, test } from 'vitest';
import { annealAlgorithm, annealDefaults, dinoPoints, distanceToShape, replayBlock, targetOf, type AnnealEvent } from '../../engine';
import { createRun } from '../../run';
import { saurusView } from './saurus-model';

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
