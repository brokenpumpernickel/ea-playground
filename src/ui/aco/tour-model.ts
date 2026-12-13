import { colonyOf, replayIteration, tspInstance, tspPlaces, type AcoEvent, type AcoSetup, type AcoState, type AcoTspSetup, type IterationSoFar } from '../../engine';
import { layoutCities, type Size } from '../route-map-model';

/** What the tour's pictures need from the screen. */
export interface TourShown {
  readonly setup: AcoTspSetup;
  /** The state at the start of the iteration on show. */
  readonly before: AcoState;
  readonly so: IterationSoFar;
  /** True while the ants build (the cursor is in an ant's stage). */
  readonly building: boolean;
}

/**
 * The colour scale of an iteration: the largest value it reaches, at its start or after its deposits (before any clamp),
 * so that evaporation visibly fades the picture and a deposit visibly brightens it.
 */
export function iterationScale(setup: AcoSetup, before: AcoState, events: readonly AcoEvent[]): number {
  let largest = Math.max(...before.tau);
  if (events.some((event) => event.kind === 'evaporate')) {
    const deposited = replayIteration(setup, before, events.filter((event) => event.kind !== 'clamp')).tau;
    largest = Math.max(largest, ...deposited);
  }
  return largest;
}

/** A tour read from city 1 (index 0), towards the lower-numbered of its two neighbours. */
export function canonicalTour(tour: readonly number[]): number[] {
  const start = tour.indexOf(0);
  const rotated = [...tour.slice(start), ...tour.slice(0, start)];
  return rotated.length > 2 && rotated[1]! > rotated[rotated.length - 1]! ? [rotated[0]!, ...rotated.slice(1).reverse()] : rotated;
}

/** The matrix's order: the best tour so far at the start of the iteration, or the nearest-neighbour tour before there is one. */
export function matrixOrder(setup: AcoTspSetup, before: AcoState): number[] {
  return canonicalTour(before.best?.path ?? tspInstance(setup.map).nearestNeighbour.tour);
}

export interface Road {
  readonly a: number;
  readonly b: number;
  readonly tau: number;
  /** τ as a share of the iteration's scale. */
  readonly share: number;
  /** How the road is drawn: 0 at the least τ on any road now, 1 at the iteration's scale. */
  readonly weight: number;
}

export interface MapView {
  readonly places: readonly (readonly [number, number])[];
  /** Every road, a < b. */
  readonly roads: readonly Road[];
  /** Every road has the same pheromone: none stands out. */
  readonly equal: boolean;
  /** The ant building: its path so far, where it stands and where it started; `closing` once only the road home is left. */
  readonly current: { readonly path: readonly number[]; readonly here: number; readonly home: number; readonly closing: boolean } | null;
  /** The tours of the ants that finished before it (while the ants build). */
  readonly finished: readonly (readonly number[])[];
  /** The tour laying pheromone at this step. */
  readonly depositing: readonly number[] | null;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b));

const isDeposit = (event: AcoEvent | null): event is Extract<AcoEvent, { kind: 'deposit' }> => event?.kind === 'deposit';

export function mapView(shown: TourShown, size: Size, scale: number): MapView {
  const colony = colonyOf(shown.setup);
  const n = colony.n;
  const tau = shown.so.tau;
  let least = Infinity;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) least = Math.min(least, tau[a * n + b]!);
  const range = scale - least;
  const roads: Road[] = [];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      const value = tau[a * n + b]!;
      roads.push({ a, b, tau: value, share: value / scale, weight: range > 0 ? Math.min(1, (value - least) / range) : 0 });
    }
  const current = shown.so.current;
  return {
    places: layoutCities(tspPlaces(colony.instance), size, 22).points,
    roads,
    equal: roads.every((road) => near(road.tau, least)),
    current: current && current.path.length > 0 ? { path: current.path, here: current.path[current.path.length - 1]!, home: current.path[0]!, closing: current.path.length === n } : null,
    finished: shown.building ? shown.so.ants.map((ant) => ant.path) : [],
    depositing: isDeposit(shown.so.last) ? shown.so.last.path : null,
  };
}

export interface MatrixCell {
  readonly row: number;
  readonly column: number;
  readonly from: number;
  readonly to: number;
  /** A city to itself: not a road. */
  readonly self: boolean;
  readonly tau: number;
  readonly share: number;
  /** One of the roads of the tour depositing at this step. */
  readonly deposit: boolean;
  /** Held at τmin or τmax by the clamp on show. */
  readonly bound: boolean;
}

export interface MatrixView {
  readonly order: readonly number[];
  readonly cells: readonly MatrixCell[];
}

export function matrixView(shown: TourShown, scale: number, order: readonly number[]): MatrixView {
  const n = order.length;
  const tau = shown.so.tau;
  const roads = new Set<number>();
  const last = shown.so.last;
  if (isDeposit(last)) {
    last.path.forEach((a, k) => {
      const b = last.path[(k + 1) % last.path.length]!;
      roads.add(a * n + b);
      roads.add(b * n + a);
    });
  }
  const clamp = shown.so.clamp;
  const cells: MatrixCell[] = [];
  order.forEach((from, row) =>
    order.forEach((to, column) => {
      const value = tau[from * n + to]!;
      cells.push({
        row,
        column,
        from,
        to,
        self: from === to,
        tau: value,
        share: value / scale,
        deposit: roads.has(from * n + to),
        // the diagonal is 0, never at a bound
        bound: clamp !== null && (near(value, clamp.lo) || near(value, clamp.hi)),
      });
    }),
  );
  return { order, cells };
}

/** Where a city's number goes: its left end (or right end for `end`) and baseline. */
export interface CityLabel {
  readonly x: number;
  readonly y: number;
  readonly anchor: 'start' | 'end' | 'middle';
}

type Box = readonly [number, number, number, number];
const overlaps = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Places each city's number beside its dot, trying eight places around it in turn (above right first) and taking the
 * first that is clear of the numbers already placed, of every dot and of the picture's edges. When none is clear,
 * the one that overlaps least is taken. Widths are estimated from the font size, generously.
 */
export function placeCityLabels(places: readonly (readonly [number, number])[], size: Size, fontSize: number, dot = 7): CityLabel[] {
  const height = fontSize * 0.8;
  const gap = dot + 2;
  const dots: Box[] = places.map(([x, y]) => [x - dot, y - dot, x + dot, y + dot]);
  const placed: Box[] = [];
  return places.map(([x, y], city) => {
    const width = String(city + 1).length * fontSize * 0.62 + 2;
    const tries: [CityLabel, Box][] = [
      [{ x: x + gap, y: y - gap + height, anchor: 'start' }, [x + gap, y - gap, x + gap + width, y - gap + height]],
      [{ x: x - gap, y: y - gap + height, anchor: 'end' }, [x - gap - width, y - gap, x - gap, y - gap + height]],
      [{ x: x + gap, y: y + gap + height, anchor: 'start' }, [x + gap, y + gap, x + gap + width, y + gap + height]],
      [{ x: x - gap, y: y + gap + height, anchor: 'end' }, [x - gap - width, y + gap, x - gap, y + gap + height]],
      [{ x: x + gap, y: y + height / 2, anchor: 'start' }, [x + gap, y - height / 2, x + gap + width, y + height / 2]],
      [{ x: x - gap, y: y + height / 2, anchor: 'end' }, [x - gap - width, y - height / 2, x - gap, y + height / 2]],
      [{ x, y: y - gap, anchor: 'middle' }, [x - width / 2, y - gap - height, x + width / 2, y - gap]],
      [{ x, y: y + gap + height, anchor: 'middle' }, [x - width / 2, y + gap, x + width / 2, y + gap + height]],
    ];
    const cost = ([, box]: [CityLabel, Box]) =>
      (box[0] < 0 || box[1] < 0 || box[2] > size.width || box[3] > size.height ? 100 : 0) +
      10 * placed.filter((other) => overlaps(box, other)).length +
      dots.filter((other, k) => k !== city && overlaps(box, other)).length;
    const best = tries.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    placed.push(best[1]);
    return best[0];
  });
}
