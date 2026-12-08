import type { Rng } from '../../run/rng';
import type { TourMoveKind } from '../tour-move';

/** What annealing needs to know about a problem: one solution, small changes to it, and what each change is worth. */

/** A place of a plane: [x, y]. */
export type XY = readonly [number, number];

export type AnnealSolution =
  | { readonly kind: 'place'; readonly at: XY }
  | { readonly kind: 'tour'; readonly tour: readonly number[] };

export type Proposal =
  | { readonly kind: 'place'; readonly from: XY; readonly to: XY }
  | { readonly kind: 'tour'; readonly move: TourMoveKind; readonly first: number; readonly second: number };

/** The two values a move is judged on, as the screen writes them, and how much worse the second is (negative: better). */
export interface Comparison {
  readonly before: number;
  readonly after: number;
  readonly delta: number;
}

export interface MoveSettings {
  readonly step: number;
  readonly tourMove: TourMoveKind;
}

/** A solution being changed, move by move. */
export interface Walk {
  /** Lower is better, whatever the problem's direction. */
  readonly cost: number;
  /** The solution's value as the screen writes it: f, a length. */
  readonly value: number;
  /** A copy that later moves do not touch. */
  solution(): AnnealSolution;
  propose(settings: MoveSettings, rng: Rng): Proposal;
  compare(proposal: Proposal): Comparison;
  apply(proposal: Proposal): void;
}

export interface Walker {
  start(rng: Rng): AnnealSolution;
  open(solution: AnnealSolution): Walk;
}

/** A standard normal number from two draws (Box–Muller), as Gaussian mutation makes it. */
export function normal(rng: Rng): number {
  const u1 = rng.next();
  const u2 = rng.next();
  return Math.sqrt(-2 * Math.log(1 - u1)) * Math.cos(2 * Math.PI * u2);
}
