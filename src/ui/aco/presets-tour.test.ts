import { describe, expect, test } from 'vitest';
import { ends, grouped, median, mentions, play, preset } from './presets-support';

const allAnts = preset('01-burma-all-ants');
const bestSoFar = preset('02-burma-best-so-far');
const maxMin = preset('03-burma-max-min');
const pheromoneOnly = preset('04-burma-pheromone-only');
const distanceOnly = preset('05-burma-distance-only');
const berlin = preset('06-berlin-all-ants');

describe('burma14', () => {
  test('all ants: seed 8 finds the shortest tour; 6 of 20 do', () => {
    const { end, found } = play(allAnts);
    expect([end.best!.value, found, end.lambda.toFixed(2)]).toEqual([3323, 14, '4.50']);
    const all = ends(allAnts, 20);
    expect(all.filter((r) => r.reached)).toHaveLength(6);
    expect(median(all.map((r) => r.end.best!.value))).toBe(3336);
    mentions(allAnts.lookFor, ['In seed 8', '3,323, at iteration 14', 'λ ends at 4.50', '6 find the shortest tour', 'median best is 3,336']);
  }, 120000);

  test('best so far only: settles on one tour, and never on the shortest', () => {
    const { end, found } = play(bestSoFar);
    expect([end.best!.value, found, end.lambda]).toEqual([3461, 10, 2]);
    const all = ends(bestSoFar, 20);
    expect(all.filter((r) => r.reached)).toHaveLength(0);
    expect(Math.max(...all.map((r) => r.found))).toBe(12);
    mentions(bestSoFar.lookFor, ['3,461 from iteration 10', 'λ falls to 2', 'None of seeds 1 to 20', 'by iteration 12']);
  }, 120000);

  test('best so far with MAX–MIN: the same seed finds the shortest tour; 7 of 20 do', () => {
    const { end, found } = play(maxMin);
    expect([end.best!.value, found, end.lambda]).toEqual([3323, 39, 2]);
    expect(ends(maxMin, 20).filter((r) => r.reached)).toHaveLength(7);
    mentions(maxMin.lookFor, ['Seed 1 finds the shortest tour, 3,323, at iteration 39', '7 find it, against none', 'λ still falls to 2']);
  }, 120000);

  test('pheromone only: never beats the nearest-neighbour tour', () => {
    const { end, run } = play(pheromoneOnly);
    expect(end.best!.value).toBe(4380);
    const all = ends(pheromoneOnly, 20);
    const nn = 3841;
    expect(Math.min(...all.map((r) => r.end.best!.value))).toBeGreaterThan(nn);
    expect(median(all.map((r) => r.end.best!.value))).toBe(4294);
    // λ near 11 of the 13 other cities
    expect(Math.round(median(all.map((r) => r.end.lambda)))).toBe(11);
    expect(run.snapshot(0).state.lambda).toBe(13);
    mentions(pheromoneOnly.lookFor, [grouped(4380), grouped(nn), 'median best is 4,294', 'near 11 of a possible 13']);
  }, 120000);

  test('distance only: nothing is learnt', () => {
    const { end, found } = play(distanceOnly);
    expect([end.best!.value, found, end.lambda.toFixed(2)]).toEqual([3416, 15, '9.86']);
    const all = ends(distanceOnly, 20);
    expect(all.filter((r) => r.reached)).toHaveLength(0);
    expect(median(all.map((r) => r.end.best!.value))).toBe(3465);
    mentions(distanceOnly.lookFor, ['3,416, found at iteration 15', 'None of seeds 1 to 20 finds 3,323', 'median best is 3,465', 'λ ends at 9.86']);
  }, 120000);
});

describe('berlin52', () => {
  test('all ants come within 2% of the shortest tour; ranked settles sooner on a longer one', () => {
    const { end, found } = play(berlin);
    expect([end.best!.value, found, end.lambda.toFixed(2)]).toEqual([7675, 159, '3.87']);
    expect(((100 * (7675 - 7542)) / 7542).toFixed(1)).toBe('1.8');
    const ranked = { ...berlin, params: { ...berlin.params, rule: 'ranked' as const } };
    const r = play(ranked);
    expect([r.end.best!.value, r.found, r.end.lambda]).toEqual([7743, 15, 2]);
    const all = ends(berlin, 5);
    const allRanked = ends(ranked, 5);
    expect(median(all.map((x) => x.end.best!.value))).toBe(7675);
    expect(median(allRanked.map((x) => x.end.best!.value))).toBe(7780);
    expect([...all, ...allRanked].filter((x) => x.reached)).toHaveLength(0);
    mentions(berlin.lookFor, ['the best is 7,675, 1.8% longer than the shortest, 7,542, found at iteration 159', 'λ ends at 3.87', 'by iteration 15 on 7,743', '7,675 (all ants) and 7,780 (ranked)']);
  }, 600000);
});
