import { applyTourMove, drawTourMove } from '../tour-move';
import { tspDistance, tspInstance, type TspOptions } from '../tsp';
import type { Walker } from './walk';

/** A tour of one of the app's maps: a move is one of the genetic algorithm's three mutation moves. */
export function tourWalker(map: TspOptions): Walker {
  const instance = tspInstance(map);
  const n = instance.coordinates.length;
  const roads = Float64Array.from({ length: n * n }, (_, k) => tspDistance(instance.rule, instance.coordinates[Math.floor(k / n)]!, instance.coordinates[k % n]!));
  const lengthOf = (tour: readonly number[]) => {
    let length = 0;
    for (let k = 0; k < n; k++) length += roads[tour[k]! * n + tour[(k + 1) % n]!]!;
    return length;
  };
  return {
    start(rng) {
      const tour = Array.from({ length: n }, (_, k) => k);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rng.next() * (i + 1));
        [tour[i], tour[j]] = [tour[j]!, tour[i]!];
      }
      return { kind: 'tour', tour };
    },
    open(solution) {
      if (solution.kind !== 'tour') throw new Error('A map needs a tour');
      let tour: readonly number[] = solution.tour;
      let value = lengthOf(tour);
      // the tour the last comparison made, so that applying the same proposal does not make it twice
      let made: { proposal: unknown; tour: number[]; length: number } | undefined;
      const result = (proposal: Parameters<ReturnType<Walker['open']>['apply']>[0]) => {
        if (proposal.kind !== 'tour') throw new Error('A map moves a tour');
        if (made?.proposal !== proposal) {
          const next = applyTourMove(tour, proposal.move, proposal.first, proposal.second);
          made = { proposal, tour: next, length: lengthOf(next) };
        }
        return made;
      };
      return {
        get cost() {
          return value;
        },
        get value() {
          return value;
        },
        solution: () => ({ kind: 'tour', tour }),
        propose({ tourMove }, rng) {
          const { first, second } = drawTourMove(tourMove, n, rng);
          return { kind: 'tour', move: tourMove, first, second };
        },
        compare(proposal) {
          const { length } = result(proposal);
          // real distances: the same route read from another place can differ in the last bits, which is no difference
          const delta = Math.abs(length - value) < 1e-9 ? 0 : length - value;
          return { before: value, after: length, delta };
        },
        apply(proposal) {
          const next = result(proposal);
          tour = next.tour;
          value = next.length;
          made = undefined;
        },
      };
    },
  };
}
