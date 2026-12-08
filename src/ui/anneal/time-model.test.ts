import { describe, expect, test } from 'vitest';
import { annealAlgorithm, annealDefaults, replayBlock, tspInstance, type AnnealParams, type AnnealSetup, type AnnealState, type BlockSoFar } from '../../engine';
import { createRun } from '../../run';
import { movesText, nearestBlock, timeView } from './time-model';

const saurus: AnnealSetup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] };
const map = { instance: 'berlin52', n: 10, seed: 1 } as const;
const berlin: AnnealSetup = { problem: 'tsp', map };
const peaks: AnnealSetup = { problem: 'landscape', function: 'two-peaks' };
const himmelblau: AnnealSetup = { problem: 'landscape', function: 'himmelblau' };

/** The panel of a run of `last` blocks, with the cursor `events` events into block `cycle` (all of it if not given). */
const shown = (setup: AnnealSetup, last: number, cycle = last, events?: number, over: Partial<AnnealParams> = {}) => {
  const params = { ...annealDefaults(setup).params, ...over };
  const run = createRun(annealAlgorithm, { setup, params, seed: 1 });
  for (let k = 0; k < last; k++) run.forwardCycle();
  const state = (block: number): AnnealState => run.snapshot(block).state;
  const all = cycle === 0 ? [] : run.events(cycle);
  const so: BlockSoFar =
    cycle === 0
      ? { ...state(0), moves: 0, visited: [] }
      : replayBlock(setup, state(cycle - 1), all.slice(0, events));
  return { state, so, view: timeView(setup, { state, last, cycle, so, atEnd: events === undefined, params }) };
};

describe('the run over time', () => {
  test('starts with one point and an axis of all the planned moves', () => {
    const { view, state } = shown(saurus, 0);
    expect(view.total).toBe(300_000);
    expect(view.now).toEqual([[0, state(0).value]]);
    expect(view.best).toBeUndefined();
    expect(view.shares.every((s) => s.blocks.length === 0)).toBe(true);
    expect(view.at).toBe(0);
    expect(view.ends).toEqual([0]);
    expect(view.label).toBe('average distance to the shape · lower is better');
  });

  test('has a point for each block, and ends at the values under the cursor', () => {
    const { view, state, so } = shown(saurus, 3, 3, 40);
    expect(view.now).toEqual([
      [0, state(0).value],
      [1000, state(1).value],
      [2000, state(2).value],
      [so.moves, so.value],
    ]);
    expect(view.at).toBe(so.moves);
    expect(so.moves).toBeGreaterThan(2000);
    expect(so.moves).toBeLessThan(3000);
    expect(view.ends).toEqual([0, 1000, 2000, 3000]);
    // looking back, the curve stops at the cursor, while the axis keeps the whole run
    const past = shown(saurus, 3, 1);
    expect(past.view.now.map(([m]) => m)).toEqual([0, 1000]);
    expect(past.view.total).toBe(300_000);
  });

  test('draws the best so far where it can differ from the value now', () => {
    const { view, state, so } = shown(berlin, 2, 2, 100);
    expect(view.best).toEqual([
      [0, state(0).best.value],
      [1000, state(1).best.value],
      [so.moves, so.best.value],
    ]);
    expect(view.label).toBe('length of the tour · lower is better');
    expect(shown(peaks, 1).view.label).toBe('f where the walker stands · higher is better');
    expect(shown(himmelblau, 1).view.label).toBe('f where the walker stands · lower is better');
    expect(shown(peaks, 1).view.best).toHaveLength(2);
  });

  test('scales the values: from nothing to the highest, and down to the shortest tour known', () => {
    const { view } = shown(saurus, 2);
    expect(view.low).toBe(0);
    expect(view.high).toBe(Math.max(...view.now.map(([, v]) => v)));
    const tour = shown(berlin, 2).view;
    const optimum = tspInstance(map).optimum;
    expect(tour.known).toEqual({ value: optimum, label: 'optimum 7,542' });
    expect(tour.low).toBe(optimum);
    expect(tour.high).toBe(Math.max(...tour.now.map(([, v]) => v)));
    expect(view.known).toBeUndefined();
    expect(shown(himmelblau, 1).view.low).toBe(0);
  });

  test('has a scale when every value is nothing, and counts a move that changed nothing as taken', () => {
    const params = annealDefaults(peaks).params;
    const flat = { moves: 0, value: 0, best: { value: 0 }, solution: { kind: 'place', at: [0, 0] }, tally: { better: 0, equal: 0, worse: 0, refused: 0, stats: 0 } };
    const block = { ...flat, moves: 20, tally: { better: 5, equal: 3, worse: 2, refused: 10, stats: 0 } };
    const view = timeView(peaks, { state: (k) => (k === 0 ? flat : block) as unknown as AnnealState, last: 1, cycle: 1, so: block as unknown as BlockSoFar, atEnd: true, params });
    expect([view.low, view.high]).toEqual([0, 1]);
    expect(view.shares[1]!.blocks).toEqual([[0, 20, 0.25, 0.5]]);
  });

  test('keeps three different labels on the axis of a tour that never left the shortest length', () => {
    // lengths on a circle are not whole numbers, and differ in their last decimals according to where the sum starts
    const params = annealDefaults(berlin).params;
    const optimum = tspInstance(map).optimum;
    const at = (value: number) => ({ moves: 0, value, best: { value }, solution: { kind: 'tour', tour: [] }, tally: { better: 0, equal: 0, worse: 0, refused: 0, stats: 0 } });
    const states = [at(optimum), { ...at(optimum + 1e-12), moves: 20 }];
    const view = timeView(berlin, { state: (k) => states[k] as unknown as AnnealState, last: 1, cycle: 1, so: states[1] as unknown as BlockSoFar, atEnd: true, params });
    expect([view.low, view.high]).toEqual([optimum, optimum + 2]);
  });

  test("shares each finished block's moves out by what became of them", () => {
    const { view, state } = shown(saurus, 2);
    expect(view.shares.map((s) => s.key)).toEqual(['better', 'worse', 'stats']);
    const t = state(2).tally;
    const [better, worse, stats] = view.shares.map((s) => s.blocks[1]!);
    expect(better).toEqual([1000, 2000, 0, t.better / 1000]);
    expect(worse).toEqual([1000, 2000, t.better / 1000, (t.better + t.equal + t.worse) / 1000]);
    expect(stats).toEqual([1000, 2000, (t.better + t.equal + t.worse) / 1000, (t.better + t.equal + t.worse + t.stats) / 1000]);
    // a block under way has no share yet
    expect(shown(saurus, 2, 2, 40).view.shares[0]!.blocks).toHaveLength(1);
    // no statistics, nothing refused by them
    expect(shown(peaks, 1).view.shares.map((s) => s.key)).toEqual(['better', 'worse']);
    // each block is as wide as its own number of moves
    const small = shown(peaks, 2).view;
    expect(small.shares[0]!.blocks.map(([from, to]) => [from, to])).toEqual([[0, 20], [20, 40]]);
    expect(small.total).toBe(2000);
  });

  test('keeps the axis as long as what has been made, past the planned blocks too', () => {
    const view = shown(saurus, 3, 3, undefined, { stop: { generationLimit: 2 } }).view;
    expect(view.total).toBe(3000);
  });
});

describe('the pictures along the run', () => {
  const blocks = (last: number, cycle = last) => shown(peaks, last, cycle).view.pictures.map((p) => [p.block, p.current]);

  test('are the start, a tenth, a quarter, half way and the newest block', () => {
    expect(blocks(0)).toEqual([[0, true]]);
    expect(blocks(3)).toEqual([[0, false], [3, true]]);
    expect(blocks(30)).toEqual([[0, false], [10, false], [25, false], [30, true]]);
    expect(blocks(100)).toEqual([[0, false], [10, false], [25, false], [50, false], [100, true]]);
    expect(blocks(100, 25)).toEqual([[0, false], [10, false], [25, true], [50, false], [100, false]]);
    expect(blocks(100, 7).every(([, current]) => !current)).toBe(true);
  });

  test('show the solution of their block, and the one under the cursor as it stands', () => {
    const { view, state, so } = shown(saurus, 3, 3, 40);
    const [first, now] = view.pictures;
    expect(first).toMatchObject({ block: 0, caption: '0 moves', value: state(0).value.toFixed(3), solution: state(0).solution });
    expect(now).toMatchObject({ block: 3, caption: `${so.moves.toLocaleString('en-US')} moves`, value: so.value.toFixed(3), solution: so.solution });
    const done = shown(saurus, 3).view.pictures[1]!;
    expect(done.caption).toBe('3,000 moves');
  });

  test('shortens the count of a million moves and more, which would not fit under a picture', () => {
    expect([0, 999_000, 1_000_000, 1_250_000, 2_000_000].map(movesText)).toEqual(['0 moves', '999,000 moves', '1M moves', '1.25M moves', '2M moves']);
  });

  test('writes a tour length as a whole number when it is one', () => {
    const { view, state } = shown(berlin, 1);
    expect(view.pictures[1]!.value).toBe(state(1).value.toLocaleString('en-US'));
  });
});

test('a place on the chart belongs to the block that ended nearest to it', () => {
  expect(nearestBlock([0, 1000, 2000, 3000], 0)).toBe(0);
  expect(nearestBlock([0, 1000, 2000, 3000], 1400)).toBe(1);
  expect(nearestBlock([0, 1000, 2000, 3000], 1600)).toBe(2);
  expect(nearestBlock([0, 1000, 2000, 3000], 250_000)).toBe(3);
});
