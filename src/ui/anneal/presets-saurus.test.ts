import { describe, expect, test } from 'vitest';
import { createRng } from '../../run';
import { cutToTwo, distanceToShape, statisticsOf, targetOf, type AnnealState, type XY } from '../../engine';
import { normal } from '../../engine/anneal/walk';
import { ends, grouped, mentions, play, preset } from './presets-support';

const star = preset('06-dino-star');
const better = preset('07-dino-only-better');
const shape = targetOf(star.setup as Parameters<typeof targetOf>[0]);
const away = (point: XY) => distanceToShape(point, shape).distance;
const pointsOf = (state: AnnealState) => (state.solution as { points: readonly XY[] }).points;
const behind = (state: AnnealState) => pointsOf(state).filter((p) => away(p) > 2).length;
const readings = (state: AnnealState) => statisticsOf(pointsOf(state)).map((v) => cutToTwo(v).toFixed(2));
const dino = ['54.26', '47.83', '16.76', '26.93', '-0.06'];

describe('the dinosaur becomes a star', () => {
  test('keeps the five statistics at every block, and the numbers are as told', () => {
    const { run, end } = play(star);
    for (let block = 0; block <= 300; block++) expect(readings(run.snapshot(block).state), `block ${block}`).toEqual(dino);
    expect(run.snapshot(0).state.value.toFixed(3)).toBe('6.365');
    expect(end.value.toFixed(3)).toBe('0.009');
    const refused = Array.from({ length: 300 }, (_, k) => run.snapshot(k + 1).state.tally.stats).reduce((a, b) => a + b, 0);
    expect(refused).toBe(25906);
    mentions(star.lookFor, ['300,000', '6.365 to 0.009', '54.26, 47.83, 16.76, 26.93 and −0.06', `${grouped(refused)} moves`]);
  }, 300000);
});

describe('the dinosaur with only better moves', () => {
  test('leaves points behind, crawling, with the statistics pushed to their edge', () => {
    const { run, end } = play(better);
    const points = pointsOf(end);
    const left = points.map((p, i) => [p, i] as const).filter(([p]) => away(p) > 2);
    expect(left).toHaveLength(10);
    expect(Math.max(...left.map(([p]) => away(p))).toFixed(0)).toBe('23');
    const halfway = pointsOf(run.snapshot(150).state);
    for (const [p, i] of left) expect(away(halfway[i]!) - away(p)).toBeLessThan(1.5);
    expect(statisticsOf(points)[0].toFixed(3)).toBe('54.269');

    // of the small steps that would bring such a point closer, few keep all five readings
    const rng = createRng(5);
    const wanted = statisticsOf(points).map(cutToTwo);
    for (const [p, i] of left) {
      let closer = 0;
      let allowed = 0;
      while (closer < 2000) {
        const q: XY = [p[0] + 0.1 * normal(rng), p[1] + 0.1 * normal(rng)];
        if (away(q) >= away(p)) continue;
        closer++;
        const next = [...points];
        next[i] = q;
        if (statisticsOf(next).map(cutToTwo).every((v, k) => v === wanted[k])) allowed++;
      }
      expect(allowed / closer, `point ${i}`).toBeLessThan(0.1);
    }
    mentions(better.lookFor, ['10 points', 'more than 2 units', 'furthest 23', 'none of them came 1.5 units closer', 'pushed to 54.269', 'more than 9 in 10']);
  }, 300000);

  test('does so on every seed tried, which the paper’s rule does not', () => {
    const only = ends(better, 10).map(behind);
    expect(Math.min(...only)).toBe(8);
    expect(Math.max(...only)).toBe(13);
    expect(Math.max(...ends(star, 10).map(behind))).toBe(1);
    mentions(better.lookFor, ['8 to 13 points behind', 'at most 1']);
  }, 600000);
});
