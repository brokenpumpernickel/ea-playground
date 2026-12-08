import { cutToTwo, dinoStatistics, distanceToShape, isTaken, statisticsOf, saurusBounds, targetOf, type AnnealSetup, type BlockSoFar, type Segment, type XY } from '../../engine';
import { fixed } from './words';

export type SaurusSetup = Extract<AnnealSetup, { problem: 'datasaurus' }>;

export const statisticNames = ['mean of x', 'mean of y', 'spread of x (sd)', 'spread of y (sd)', 'correlation'] as const;

/** Sideways a unit is drawn this much longer than upwards: the ratio of the data's spreads, so that equal spreads look equal. */
export const saurusStretch = dinoStatistics[3] / dinoStatistics[2];

/** Where the data are in a picture of a given width. It covers the whole square the points may move in. */
export function saurusScale(width: number) {
  const height = Math.round(width / saurusStretch);
  const { lo, hi } = saurusBounds;
  return {
    width,
    height,
    x: (v: number) => ((v - lo) / (hi - lo)) * width,
    y: (v: number) => height - ((v - lo) / (hi - lo)) * height,
    back: (px: number, py: number): XY => [lo + (px / width) * (hi - lo), lo + ((height - py) / height) * (hi - lo)],
  };
}

const shortNames = ['mean x', 'mean y', 'sd x', 'sd y', 'corr.'] as const;

export interface SaurusView {
  readonly points: readonly XY[];
  /** What the points are judged against. */
  readonly target: readonly Segment[];
  /** The point of the move on show, and the nearest place of the shape to it. */
  readonly selected?: { readonly at: XY; readonly nearest: XY };
  readonly cards: readonly {
    readonly name: string;
    /** What stands over the value: the name, or that the move on show would change it, kept to one line. */
    readonly label: string;
    readonly text: string;
    /** Whether it reads as the dinosaur's. */
    readonly same: boolean;
    /** Whether the move on show would have changed it. */
    readonly hit: boolean;
  }[];
  /** The average distance of the points to the shape. */
  readonly average: string;
}

export function saurusView(setup: SaurusSetup, so: BlockSoFar): SaurusView {
  if (so.solution.kind !== 'points') throw new Error('The Datasaurus needs points');
  const points = so.solution.points;
  const target = targetOf(setup);
  const statistics = statisticsOf(points);
  const changed = so.last?.statistics?.changed;
  let selected: SaurusView['selected'];
  const proposal = so.last?.propose.proposal;
  if (proposal?.kind === 'point') {
    const at = so.last!.apply && isTaken(so.last!.apply.outcome) ? proposal.to : proposal.from;
    selected = { at, nearest: distanceToShape(at, target).at };
  }
  return {
    points,
    target,
    ...(selected ? { selected } : {}),
    cards: statisticNames.map((name, k) => ({
      name,
      label: changed?.[k] ? `${shortNames[k]} would change` : name,
      text: fixed(cutToTwo(statistics[k]!)),
      same: cutToTwo(statistics[k]!) === cutToTwo(dinoStatistics[k]!),
      hit: changed?.[k] ?? false,
    })),
    average: fixed(so.value, 3),
  };
}
