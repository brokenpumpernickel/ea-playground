import { colonyOf, type AcoSetup, type AcoState } from '../../engine';
import { lengthText } from './words';

/** A chart's box: its size and the margins inside it for the axes. */
export interface ChartBox {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface Line {
  readonly name: string;
  readonly d: string;
}

export interface Reference {
  readonly label: string;
  readonly y: number;
  readonly kind: 'neighbour' | 'optimum';
}

export interface ValueChart {
  /** best so far, iteration best, iteration mean: in that order. */
  readonly lines: readonly Line[];
  readonly references: readonly Reference[];
  readonly ticks: readonly { readonly y: number; readonly label: string }[];
  /** Where an iteration sits along x, and the iteration at an x. */
  readonly x: (iteration: number) => number;
  readonly iterationAt: (x: number) => number;
  readonly title: string;
}

export interface LambdaChart {
  readonly d: string;
  readonly ticks: readonly { readonly y: number; readonly label: string }[];
  readonly x: (iteration: number) => number;
  readonly iterationAt: (x: number) => number;
  /** What the lowest value means, and where λ is now. */
  readonly caption: string;
  /** With the bounds on, what they do and do not keep up. */
  readonly note: string | null;
}

/** The iterations the small pictures show: 1, 5, 10, 25 and the last recorded, as far as they exist. */
export function pictureIterations(last: number): number[] {
  return [...new Set([1, 5, 10, 25, last].filter((k) => k >= 1 && k <= last))].sort((a, b) => a - b);
}

const scaleX = (box: ChartBox, limit: number) => {
  const span = box.width - box.left - box.right;
  const x = (k: number) => box.left + ((k - 0.5) / limit) * span;
  const iterationAt = (px: number) => Math.min(limit, Math.max(1, Math.round(((px - box.left) / span) * limit + 0.5)));
  return { x, iterationAt };
};

const path = (points: readonly (readonly [number, number])[]) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/**
 * Tour length (or q) over the recorded iterations: the best so far, the iteration's best and its mean, against the
 * nearest-neighbour tour and the optimum (or the best grid point, q = 1).
 */
export function valueChart(setup: AcoSetup, states: readonly AcoState[], limit: number, box: ChartBox): ValueChart {
  const colony = colonyOf(setup);
  const run = states.slice(1);
  const tsp = colony.kind === 'tsp';
  const values = run.flatMap((s) => [s.best!.value, s.iterationBest!, s.mean!]);
  const refs = colony.kind === 'tsp' ? [colony.instance.nearestNeighbour.length, colony.instance.optimum] : [1];
  let lo = Math.min(...values, ...refs, ...(tsp ? [] : [0]));
  let hi = Math.max(...values, ...refs);
  const pad = tsp ? (hi - lo) * 0.06 || 1 : 0.04;
  lo -= pad;
  hi += pad;
  const { x, iterationAt } = scaleX(box, limit);
  const y = (v: number) => box.top + (box.height - box.top - box.bottom) * (1 - (v - lo) / (hi - lo));
  const series = (pick: (s: AcoState) => number) => path(run.map((s) => [x(s.iteration), y(pick(s))] as const));
  const references: Reference[] =
    colony.kind === 'tsp'
      ? [
          { label: `nearest neighbour ${lengthText(colony.instance.nearestNeighbour.length)}`, y: y(colony.instance.nearestNeighbour.length), kind: 'neighbour' },
          { label: `optimum ${lengthText(colony.instance.optimum)}`, y: y(colony.instance.optimum), kind: 'optimum' },
        ]
      : [{ label: 'best grid point, q = 1', y: y(1), kind: 'optimum' }];
  // a grid's q runs from 0 to 1, and its ticks say so; a tour's lengths are its own
  const ticks = [0, 1, 2, 3, 4].map((g) => {
    const v = tsp ? lo + ((hi - lo) * g) / 4 : g / 4;
    return { y: y(v), label: tsp ? lengthText(Math.round(v)) : v.toFixed(2) };
  });
  return {
    lines: [
      { name: 'best so far', d: series((s) => s.best!.value) },
      { name: 'iteration best', d: series((s) => s.iterationBest!) },
      { name: 'iteration mean', d: series((s) => s.mean!) },
    ],
    references,
    ticks,
    x,
    iterationAt,
    title: tsp ? 'tour length · shorter is better' : 'q of the point · higher is better',
  };
}

/** The λ-branching factor over the recorded iterations, from all the choices still open (n − 1 on a map, N on a grid) down to one. */
export function lambdaChart(setup: AcoSetup, states: readonly AcoState[], limit: number, box: ChartBox, bounds: boolean): LambdaChart {
  const colony = colonyOf(setup);
  const tsp = colony.kind === 'tsp';
  const top = tsp ? colony.n - 1 : colony.n;
  const floor = tsp ? 2 : 1;
  const { x, iterationAt } = scaleX(box, limit);
  const y = (v: number) => box.top + (box.height - box.top - box.bottom) * (1 - (v - floor + 0.5) / (top - floor + 1));
  const now = states.at(-1)!.lambda;
  const settled = tsp ? '2 = settled on one tour' : '1 = settled on one point';
  return {
    d: path(states.map((s) => [s.iteration === 0 ? x(0.5) : x(s.iteration), y(s.lambda)] as const)),
    ticks: [top, Math.round((top + floor) / 2), floor].map((v) => ({ y: y(v), label: String(v) })),
    x,
    iterationAt,
    caption: `${settled} · now ${now.toFixed(2)}`,
    note: bounds ? `The bounds keep a chance on every ${tsp ? 'road' : 'value'}.` : null,
  };
}
