import { describe, expect, test } from 'vitest';
import { annealAlgorithm, annealDefaults, applyTourMove, replayBlock, tourEdgeSet, tspInstance, type AnnealEvent, type AnnealSetup, type BlockSoFar, type TourMoveKind } from '../../engine';
import { createRun } from '../../run';
import { tourBefore, tourView } from './tour-model';

const berlin = { problem: 'tsp', map: { instance: 'berlin52', n: 10, seed: 1 } } as const satisfies AnnealSetup;
const circle = { problem: 'tsp', map: { instance: 'circle', n: 6, seed: 1 } } as const satisfies AnnealSetup;
const size = { width: 540, height: 508 };

const run = (blocks: number, tourMove: TourMoveKind = 'inversion') => {
  const params = { ...annealDefaults(berlin).params, tourMove };
  const made = createRun(annealAlgorithm, { setup: berlin, params, seed: 3 });
  for (let k = 0; k < blocks; k++) made.forwardCycle();
  return made;
};
const tourOf = (solution: BlockSoFar['solution']) => {
  if (solution.kind !== 'tour') throw new Error('not a tour');
  return solution.tour;
};
/** The first move of block 1 that ends this way, as the cursor sees it before and after Apply. */
const movement = (outcome: 'better' | 'refused', tourMove: TourMoveKind = 'inversion') => {
  const made = run(1, tourMove);
  const events = made.events(1);
  const at = events.findIndex((e: AnnealEvent) => 'phase' in e && e.phase === 'apply' && e.outcome === outcome);
  const before = made.snapshot(0).state;
  return { open: replayBlock(berlin, before, events.slice(0, at)), done: replayBlock(berlin, before, events.slice(0, at + 1)) };
};
const roads = (view: ReturnType<typeof tourView>, kind: string) => new Set(view.roads.filter((r) => r.kind === kind).map((r) => (r.a < r.b ? `${r.a}-${r.b}` : `${r.b}-${r.a}`)));
const difference = (a: ReadonlySet<string>, b: ReadonlySet<string>) => new Set([...a].filter((e) => !b.has(e)));

describe('the tour on its map', () => {
  test('starts with every road of the starting tour and nothing marked', () => {
    const state = run(0).snapshot(0).state;
    const view = tourView(berlin, size, { ...state, moves: 0, visited: [] });
    expect(view.places).toHaveLength(52);
    expect(view.places.every(([x, y]) => x >= 0 && x <= 540 && y >= 0 && y <= 508)).toBe(true);
    expect(roads(view, 'stays')).toEqual(new Set(tourEdgeSet(tourOf(state.solution))));
    expect(view.roads).toHaveLength(52);
    expect(view.stops).toEqual([]);
    expect(view.note).toBe('The tour as it stands.');
  });

  for (const kind of ['inversion', 'swap', 'insertion'] as const) {
    test(`marks exactly the roads a ${kind} takes away and adds`, () => {
      const { open, done } = movement('better', kind);
      const proposal = open.last!.propose.proposal;
      if (proposal.kind !== 'tour') throw new Error('not a tour move');
      const before = tourOf(open.solution);
      const after = applyTourMove(before, kind, proposal.first, proposal.second);
      expect(tourOf(done.solution)).toEqual(after);
      // the tour the move started from can be told from the tour it made
      expect(tourBefore(done)).toEqual(before);
      expect(tourBefore(open)).toEqual(before);
      const goes = difference(tourEdgeSet(before), tourEdgeSet(after));
      const comes = difference(tourEdgeSet(after), tourEdgeSet(before));
      expect(goes.size).toBeGreaterThan(0);
      for (const so of [open, done]) {
        const view = tourView(berlin, size, so);
        expect(roads(view, 'goes')).toEqual(goes);
        expect(roads(view, 'comes')).toEqual(comes);
        expect(roads(view, 'stays')).toEqual(difference(tourEdgeSet(before), goes));
        expect(view.stops).toEqual([
          { city: before[proposal.first], label: `stop ${proposal.first + 1}` },
          { city: before[proposal.second], label: `stop ${proposal.second + 1}` },
        ]);
      }
      expect(tourView(berlin, size, open).note).toBe(`The move would take away ${goes.size} roads (dashed) and add ${comes.size} (thick).`);
      expect(tourView(berlin, size, done).note).toBe(`Taken: ${goes.size} roads went (dashed) and ${comes.size} came (thick).`);
    });
  }

  test('leaves the tour as it was after a refused move, dotting the roads it would have added', () => {
    const { open, done } = movement('refused');
    const view = tourView(berlin, size, done);
    const before = tourOf(done.solution);
    expect(roads(view, 'stays')).toEqual(new Set(tourEdgeSet(before)));
    expect(roads(view, 'goes').size).toBe(0);
    expect(roads(view, 'never')).toEqual(roads(tourView(berlin, size, open), 'comes'));
    expect(view.note).toBe(`Refused: the tour stays as it was (dotted: the ${roads(view, 'never').size} roads it would have added).`);
  });

  test('says when a move gives the same route', () => {
    const tour = [0, 1, 2, 3, 4, 5];
    const so = { solution: { kind: 'tour', tour }, value: 6, best: { value: 6, solution: { kind: 'tour', tour } }, last: { propose: { proposal: { kind: 'tour', move: 'inversion', first: 0, second: 5 } } } } as unknown as BlockSoFar;
    const view = tourView(circle, size, so);
    expect(view.note).toBe('This move gives the same route, only read differently: no road changes.');
    expect(view.roads.map((r) => r.kind)).toEqual(Array(6).fill('stays'));
    expect(view.stops).toHaveLength(2);
  });

  test('compares the length with the shortest tour known', () => {
    const made = run(30);
    const state = made.snapshot(30).state;
    const view = tourView(berlin, size, { ...state, visited: [] });
    const { optimum } = tspInstance(berlin.map);
    expect(view.cards).toEqual([
      { name: 'length of the tour', value: state.value.toLocaleString('en-US') },
      { name: 'best so far', value: state.best.value.toLocaleString('en-US') },
      { name: 'shortest known tour', value: '7,542' },
      { name: 'best is longer by', value: `${(((state.best.value - optimum) / optimum) * 100).toFixed(1)}%` },
    ]);
    expect(view.best).toEqual(tourOf(state.best.solution));
    expect(view.optimal).toEqual(tspInstance(berlin.map).optimalTour);
    expect(view.sentence).toBe(`A tour of 52 cities, ${state.value.toLocaleString('en-US')} long. Best so far ${state.best.value.toLocaleString('en-US')}, the shortest known 7,542.`);
    // lengths that are not whole numbers are written to one decimal
    const start = createRun(annealAlgorithm, { setup: circle, params: annealDefaults(circle).params, seed: 3 }).snapshot(0).state;
    expect(tourView(circle, size, { ...start, moves: 0, visited: [] }).cards[0]!.value).toBe(start.value.toFixed(1));
  });
});
