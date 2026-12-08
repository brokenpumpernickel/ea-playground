import type { Rng } from '../run/rng';
import type { Gene } from './chromosome';

/** The three moves of a tour (ADR 0007), used by the genetic algorithm's mutation and by simulated annealing. */
export type TourMoveKind = 'swap' | 'inversion' | 'insertion';

/**
 * Two positions of an n-city tour from two draws: i = ⌊r1·n⌋ and, of the other n − 1 positions in order, the
 * ⌊r2·(n − 1)⌋-th, j. Swap and inversion use the two sorted (`first` < `second`); insertion takes the city at
 * `first` (= i) out and puts it at position `second` (= j).
 */
export function drawTourMove(kind: TourMoveKind, n: number, rng: Rng): { first: number; second: number; r: [number, number] } {
  const r1 = rng.next();
  const r2 = rng.next();
  const i = Math.floor(r1 * n);
  const k = Math.floor(r2 * (n - 1));
  const j = k < i ? k : k + 1;
  const [first, second] = kind === 'insertion' ? [i, j] : i < j ? [i, j] : [j, i];
  return { first, second, r: [r1, r2] };
}

export function applyTourMove(tour: readonly Gene[], kind: TourMoveKind, first: number, second: number): Gene[] {
  if (kind === 'inversion') return [...tour.slice(0, first), ...tour.slice(first, second + 1).reverse(), ...tour.slice(second + 1)];
  const after = [...tour];
  if (kind === 'swap') {
    after[first] = tour[second]!;
    after[second] = tour[first]!;
  } else {
    const [city] = after.splice(first, 1);
    after.splice(second, 0, city!);
  }
  return after;
}
