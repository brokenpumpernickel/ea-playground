import { applyTourMove, edgeKey, isTaken, tourEdgeSet, tspInstance, tspPlaces, type AnnealSetup, type BlockSoFar, type TourMoveKind } from '../../engine';
import { layoutCities, type Size } from '../route-map-model';
import { count, fixed, lengthText } from './words';

export type TourSetup = Extract<AnnealSetup, { problem: 'tsp' }>;

export const moveNames: Record<TourMoveKind, string> = { inversion: 'Reverse a part (2-opt)', swap: 'Swap two cities', insertion: 'Move one city' };

/** A road of the picture: one the tour keeps, one the move takes away or adds, or one a refused move would have added. */
export type RoadKind = 'stays' | 'goes' | 'comes' | 'never';

export interface TourView {
  /** Where each city lies in a picture of the size asked for. */
  readonly places: readonly (readonly [number, number])[];
  readonly roads: readonly { readonly a: number; readonly b: number; readonly kind: RoadKind }[];
  /** The two cities the move on show names, by their stops in the tour it started from. */
  readonly stops: readonly { readonly city: number; readonly label: string }[];
  readonly cards: readonly { readonly name: string; readonly value: string }[];
  readonly best: readonly number[];
  readonly optimal: readonly number[];
  readonly note: string;
  readonly sentence: string;
}

const tourOf = (solution: BlockSoFar['solution']): readonly number[] => {
  if (solution.kind !== 'tour') throw new Error('A map needs a tour');
  return solution.tour;
};

/** The tour the move on show started from: a move that was taken is undone (an insertion backwards, the others again). */
export function tourBefore(so: BlockSoFar): readonly number[] {
  const tour = tourOf(so.solution);
  const proposal = so.last?.propose.proposal;
  if (proposal?.kind !== 'tour' || !so.last!.apply || !isTaken(so.last!.apply.outcome)) return tour;
  const { move, first, second } = proposal;
  return move === 'insertion' ? applyTourMove(tour, move, second, first) : applyTourMove(tour, move, first, second);
}

export function tourView(setup: TourSetup, size: Size, so: BlockSoFar): TourView {
  const instance = tspInstance(setup.map);
  const proposal = so.last?.propose.proposal;
  const before = tourBefore(so);
  const apply = so.last?.apply;
  const fate = !apply ? 'open' : isTaken(apply.outcome) ? 'taken' : 'refused';

  const after = proposal?.kind === 'tour' ? applyTourMove(before, proposal.move, proposal.first, proposal.second) : before;
  const old = tourEdgeSet(before);
  const made = tourEdgeSet(after);
  const goes = [...old].filter((edge) => !made.has(edge));
  const comes = [...made].filter((edge) => !old.has(edge));
  const roads: TourView['roads'][number][] = [];
  const draw = (tour: readonly number[], kind: (edge: string) => RoadKind | undefined) =>
    tour.forEach((a, k) => {
      const b = tour[(k + 1) % tour.length]!;
      const as = kind(edgeKey(a, b));
      if (as) roads.push({ a, b, kind: as });
    });
  draw(before, (edge) => (goes.includes(edge) && fate !== 'refused' ? 'goes' : 'stays'));
  draw(after, (edge) => (comes.includes(edge) ? (fate === 'refused' ? 'never' : 'comes') : undefined));

  const n = (v: number) => count(v);
  let note = 'The tour as it stands.';
  if (proposal?.kind === 'tour') {
    if (goes.length === 0) note = 'This move gives the same route, only read differently: no road changes.';
    else if (fate === 'open') note = `The move would take away ${n(goes.length)} roads (dashed) and add ${n(comes.length)} (thick).`;
    else if (fate === 'taken') note = `Taken: ${n(goes.length)} roads went (dashed) and ${n(comes.length)} came (thick).`;
    else note = `Refused: the tour stays as it was (dotted: the ${n(comes.length)} roads it would have added).`;
  }

  const length = lengthText(so.value);
  const best = lengthText(so.best.value);
  const shortest = lengthText(instance.optimum);
  return {
    places: layoutCities(tspPlaces(instance), size, 18).points,
    roads,
    stops:
      proposal?.kind === 'tour'
        ? [proposal.first, proposal.second].map((stop) => ({ city: before[stop]!, label: `stop ${stop + 1}` }))
        : [],
    cards: [
      { name: 'length of the tour', value: length },
      { name: 'best so far', value: best },
      { name: 'shortest known tour', value: shortest },
      { name: 'best is longer by', value: `${fixed(Math.max(0, ((so.best.value - instance.optimum) / instance.optimum) * 100), 1)}%` },
    ],
    best: tourOf(so.best.solution),
    optimal: instance.optimalTour,
    note,
    sentence: `A tour of ${tourOf(so.solution).length} cities, ${length} long. Best so far ${best}, the shortest known ${shortest}.`,
  };
}
