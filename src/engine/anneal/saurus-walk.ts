import type { Rng } from '../../run/rng';
import { dinoPoints } from './dino';
import { cutToTwo, dinoStatistics, distanceToShape, statisticsFromSums, statisticsOf, sumsOf, targetOf, type Statistics, type Sums } from './shapes';
import { normal, type Walker, type XY } from './walk';

/** The points never leave this square, which reaches a little beyond 0 to 100 so that fitted shapes fit in it. */
export const saurusBounds = { lo: -9, hi: 109 } as const;
const inside = ([x, y]: XY) => x >= saurusBounds.lo && x <= saurusBounds.hi && y >= saurusBounds.lo && y <= saurusBounds.hi;

const wanted = dinoStatistics.map(cutToTwo);
/** Which of the five would read differently from the dinosaur's. */
const changedFrom = (statistics: Statistics) => statistics.map((v, k) => cutToTwo(v) !== wanted[k]);

/** A number of standard deviations no further out than 1.7, so that the cloud stays well inside the picture. */
const near = (rng: Rng) => {
  let z = normal(rng);
  while (Math.abs(z) > 1.7) z = normal(rng);
  return z;
};

const standardised = (values: readonly number[]) => {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  return values.map((v) => (v - mean) / sd);
};

/** A shapeless cloud with the dinosaur's five statistics. */
export function plainCloud(rng: Rng): XY[] {
  const n = dinoPoints.length;
  const [mx, my, sdx, sdy, r] = dinoStatistics;
  for (let attempt = 0; attempt < 100; attempt++) {
    const x = standardised(Array.from({ length: n }, () => near(rng)));
    let y = standardised(Array.from({ length: n }, () => near(rng)));
    const correlation = x.reduce((sum, v, i) => sum + v * y[i]!, 0) / (n - 1);
    y = standardised(y.map((v, i) => v - correlation * x[i]!));
    const points = x.map((v, i): XY => [
      Math.round((mx + sdx * v) * 1e4) / 1e4,
      Math.round((my + sdy * (r * v + Math.sqrt(1 - r * r) * y[i]!)) * 1e4) / 1e4,
    ]);
    // rounding to four decimals can tip a statistic over a boundary; then draw another
    if (!changedFrom(statisticsOf(points)).some(Boolean) && points.every(inside)) return points;
  }
  throw new Error('No cloud with the wanted statistics was found');
}

export function saurusWalker(setup: Parameters<typeof targetOf>[0] & { readonly start: 'dino' | 'cloud' }): Walker {
  const target = targetOf(setup);
  const distance = (point: XY) => distanceToShape(point, target).distance;
  return {
    start(rng) {
      return { kind: 'points', points: setup.start === 'cloud' ? plainCloud(rng) : dinoPoints };
    },
    open(solution) {
      if (solution.kind !== 'points') throw new Error('The Datasaurus needs points');
      const points = [...solution.points];
      const n = points.length;
      const distances = points.map(distance);
      let total = distances.reduce((a, b) => a + b, 0);
      let sums: Sums = sumsOf(points);
      let statistics = statisticsFromSums(sums, n);
      const sumsAfter = (from: XY, to: XY): Sums => [
        sums[0] + to[0] - from[0],
        sums[1] + to[1] - from[1],
        sums[2] + to[0] * to[0] - from[0] * from[0],
        sums[3] + to[1] * to[1] - from[1] * from[1],
        sums[4] + to[0] * to[1] - from[0] * from[1],
      ];
      return {
        get cost() {
          return total / n;
        },
        get value() {
          return total / n;
        },
        solution: () => ({ kind: 'points', points: [...points] }),
        propose({ step }, rng) {
          for (;;) {
            const index = Math.floor(rng.next() * n);
            const from = points[index]!;
            const x = from[0] + step * normal(rng);
            const y = from[1] + step * normal(rng);
            if (inside([x, y])) return { kind: 'point', index, from, to: [x, y] };
          }
        },
        compare(proposal) {
          if (proposal.kind !== 'point') throw new Error('The Datasaurus moves a point');
          const before = distances[proposal.index]!;
          const after = distance(proposal.to);
          return { before, after, delta: after - before };
        },
        statistics: () => statistics,
        check(proposal) {
          if (proposal.kind !== 'point') throw new Error('The Datasaurus moves a point');
          const after = statisticsFromSums(sumsAfter(proposal.from, proposal.to), n);
          return { after, changed: changedFrom(after) };
        },
        apply(proposal) {
          if (proposal.kind !== 'point') throw new Error('The Datasaurus moves a point');
          const { index, from, to } = proposal;
          sums = sumsAfter(from, to);
          statistics = statisticsFromSums(sums, n);
          const d = distance(to);
          total += d - distances[index]!;
          distances[index] = d;
          points[index] = to;
        },
      };
    },
  };
}
