import { cutToTwo, dinoStatistics, distanceToShape, isTaken, statisticsOf, targetOf, type AnnealSetup, type BlockSoFar, type Segment, type XY } from '../../engine';
import { fixed } from './words';

export type SaurusSetup = Extract<AnnealSetup, { problem: 'datasaurus' }>;

export const statisticNames = ['mean of x', 'mean of y', 'spread of x (sd)', 'spread of y (sd)', 'correlation'] as const;

export interface SaurusView {
  readonly points: readonly XY[];
  /** What the points are judged against. */
  readonly target: readonly Segment[];
  /** The point of the move on show, and the nearest place of the shape to it. */
  readonly selected?: { readonly at: XY; readonly nearest: XY };
  readonly cards: readonly {
    readonly name: string;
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
      text: fixed(cutToTwo(statistics[k]!)),
      same: cutToTwo(statistics[k]!) === cutToTwo(dinoStatistics[k]!),
      hit: changed?.[k] ?? false,
    })),
    average: fixed(so.value, 3),
  };
}
