import { describe, expect, it } from 'vitest';
import { acoAlgorithm, acoDefaults, type AcoParams, type AcoTspSetup } from '../../engine';
import { createRun } from '../../run';
import { tspInstance, tspPlaces } from '../../engine';
import { layoutCities } from '../route-map-model';
import { canonicalTour, iterationScale, mapView, matrixOrder, matrixView, placeCityLabels, type TourShown } from './tour-model';

// five cities evenly on a circle: neighbours a apart
const a = 200 * Math.sin(Math.PI / 5);
const circle5 = (ants: number, tau0: number): AcoTspSetup => ({ problem: 'tsp', map: { instance: 'circle', n: 5, seed: 1 }, ants, tau0 });
const params = (over: Partial<AcoParams> = {}): AcoParams => ({ alpha: 1, beta: 2, rho: 0.5, q: 1, rule: 'all', elite: 5, ranked: 6, bounds: false, stop: { generationLimit: 10, atOptimum: false }, ...over });
/** The first iteration of a run, its events and the state before it. */
const first = (setup: AcoTspSetup, p: AcoParams, seed = 1) => {
  const run = createRun(acoAlgorithm, { setup, params: p, seed });
  run.forwardCycle();
  return { before: run.snapshot(0).state, after: run.snapshot(1).state, events: run.events(1) };
};

describe('the colour scale', () => {
  it('is the largest value at the iteration’s start when evaporation and the deposits stay below it', () => {
    const { before, events } = first(circle5(1, 1), params());
    expect(iterationScale(circle5(1, 1), before, events)).toBe(1);
  });

  it('is the largest value after the deposits when they rise above the start', () => {
    const { before, events } = first(circle5(1, 0.001), params());
    // one ant on a circle of five keeps to the rim with these draws only if the seed says so: read its tour
    const tour = events.filter((e) => e.kind === 'deposit')[0]!;
    expect(iterationScale(circle5(1, 0.001), before, events)).toBeCloseTo(0.0005 + 1 / tour.value, 15);
  });

  it('counts the deposits before the clamp lowers them', () => {
    // Elitist with one ant: the ant once and the best so far five times, 6 Q / L in all, well above τmax = Q / (ρ L)
    const { before, after, events } = first(circle5(1, 0.001), params({ rule: 'elitist', q: 100, bounds: true }));
    const L = after.best!.value;
    expect(iterationScale(circle5(1, 0.001), before, events)).toBeCloseTo(0.0005 + (6 * 100) / L, 12);
    expect(Math.max(...after.tau)).toBeCloseTo(100 / (0.5 * L), 12);
  });

  it('at the start of the run is the starting value', () => {
    const run = createRun(acoAlgorithm, { setup: circle5(5, 0.25), params: params(), seed: 1 });
    expect(iterationScale(circle5(5, 0.25), run.snapshot(0).state, [])).toBe(0.25);
  });
});

describe('the order of the matrix', () => {
  it('reads a tour from city 1, towards the lower-numbered of its two neighbours', () => {
    expect(canonicalTour([3, 4, 0, 2, 1])).toEqual([0, 2, 1, 3, 4]);
    expect(canonicalTour([2, 0, 4, 3, 1])).toEqual([0, 2, 1, 3, 4]);
    expect(canonicalTour([0, 1, 2])).toEqual([0, 1, 2]);
  });

  it('follows the best tour so far at the start of the iteration, or the nearest-neighbour tour before there is one', () => {
    const burma: AcoTspSetup = { problem: 'tsp', map: { instance: 'burma14', n: 10, seed: 1 }, ants: 14, tau0: 0.004 };
    const run = createRun(acoAlgorithm, { setup: burma, params: acoDefaults(burma).params, seed: 1 });
    run.forwardCycle();
    run.forwardCycle();
    const nn = matrixOrder(burma, run.snapshot(0).state);
    expect(nn).toHaveLength(14);
    expect(nn[0]).toBe(0);
    expect(new Set(nn).size).toBe(14);
    expect(matrixOrder(burma, run.snapshot(1).state)).toEqual(canonicalTour(run.snapshot(1).state.best!.path));
  });
});

describe('the map', () => {
  const setup = circle5(2, 1);
  const size = { width: 400, height: 400 };

  it('draws every road at the start with its share of the scale', () => {
    const { before } = first(setup, params());
    const shown: TourShown = { setup, before, so: { tau: before.tau, ants: [], current: null, best: null, evaporated: false, deposits: [], clamp: null, last: null }, building: false };
    const view = mapView(shown, size, 1);
    expect(view.places).toHaveLength(5);
    expect(view.roads).toHaveLength(10);
    expect(view.roads.every((road) => road.share === 1)).toBe(true);
    // every road alike: nothing stands out, so every road is drawn at the least weight
    expect(view.roads.every((road) => road.weight === 0)).toBe(true);
    expect(view.equal).toBe(true);
    expect(view.current).toBeNull();
    expect(view.depositing).toBeNull();
  });

  it('while an ant builds: the roads as at the start, its tour so far, and the tours finished before it', () => {
    const { before } = first(setup, params());
    const shown: TourShown = {
      setup,
      before,
      so: { tau: before.tau, ants: [{ ant: 1, path: [0, 1, 2, 3, 4], value: 5 * a }], current: { ant: 2, path: [1, 3] }, best: null, evaporated: false, deposits: [], clamp: null, last: null },
      building: true,
    };
    const view = mapView(shown, size, 1);
    expect(view.current).toEqual({ path: [1, 3], here: 3, home: 1, closing: false });
    expect(view.finished).toEqual([[0, 1, 2, 3, 4]]);
  });

  it('once an ant has visited every city, shows the road home it will close with', () => {
    const { before } = first(setup, params());
    const so = { tau: before.tau, ants: [], current: { ant: 1, path: [0, 1, 2, 3, 4] }, best: null, evaporated: false, deposits: [], clamp: null, last: null };
    expect(mapView({ setup, before, so, building: true }, size, 1).current).toMatchObject({ here: 4, home: 0, closing: true });
  });

  it('during the deposit shows the tour depositing, and the pheromone as it stands', () => {
    const { before, events } = first(setup, params());
    const deposits = events.filter((e) => e.kind === 'deposit');
    const ants = [{ ant: 1, path: [0, 1, 2, 3, 4], value: 5 * a }];
    const so = { tau: [...before.tau].map((v) => v / 2), ants, current: null, best: null, evaporated: true, deposits: [deposits[0]!], clamp: null, last: deposits[0]! };
    const view = mapView({ setup, before, so, building: false }, size, 2);
    expect(view.depositing).toEqual(deposits[0]!.path);
    // the ants' own tours are not drawn once they have all finished
    expect(view.finished).toEqual([]);
    expect(view.roads.every((road) => road.share === 0.25)).toBe(true);
  });

  it('weighs each road from the least pheromone on any road now (weight 0) to the scale (weight 1)', () => {
    const { before } = first(setup, params());
    // roads 1–2 at 3, 2–3 at 2, every other road at 1, on a scale of 5
    const tau: number[] = before.tau.map((_, k) => (k % 6 === 0 ? 0 : 1));
    const set = (a: number, b: number, v: number) => ((tau[a * 5 + b] = v), (tau[b * 5 + a] = v));
    set(0, 1, 3);
    set(1, 2, 2);
    const so = { tau, ants: [], current: null, best: null, evaporated: true, deposits: [], clamp: null, last: null };
    const view = mapView({ setup, before, so, building: false }, size, 5);
    const road = (a: number, b: number) => view.roads.find((r) => r.a === a && r.b === b)!;
    expect(road(0, 1).weight).toBe(0.5);
    expect(road(1, 2).weight).toBe(0.25);
    expect(road(2, 4).weight).toBe(0);
    expect(view.equal).toBe(false);
  });
});

describe('the matrix', () => {
  it('has a cell for every pair of cities in the order given, with the share of the scale; the diagonal is not a road', () => {
    const setup = circle5(1, 1);
    const { before } = first(setup, params());
    const so = { tau: before.tau, ants: [], current: null, best: null, evaporated: false, deposits: [], clamp: null, last: null };
    const view = matrixView({ setup, before, so, building: false }, 2, [0, 2, 4, 1, 3]);
    expect(view.cells).toHaveLength(25);
    expect(view.cells[1]).toMatchObject({ row: 0, column: 1, from: 0, to: 2, share: 0.5, self: false });
    expect(view.cells[0]).toMatchObject({ self: true });
  });

  it('marks the depositing tour’s roads both ways, and values held at a bound after the clamp', () => {
    const setup = circle5(1, 10);
    const { before, after, events } = first(setup, params({ bounds: true }));
    const deposit = events.find((e) => e.kind === 'deposit')!;
    const clamp = events.find((e) => e.kind === 'clamp')!;
    const order = [0, 1, 2, 3, 4];
    const during = matrixView({ setup, before, so: { tau: before.tau, ants: [], current: null, best: null, evaporated: true, deposits: [deposit], clamp: null, last: deposit }, building: false }, 10, order);
    const path = deposit.path;
    const [i, j] = [path[0]!, path[1]!];
    expect(during.cells.find((c) => c.from === i && c.to === j)!.deposit).toBe(true);
    expect(during.cells.find((c) => c.from === j && c.to === i)!.deposit).toBe(true);
    expect(during.cells.filter((c) => c.deposit)).toHaveLength(10);
    expect(during.cells.some((c) => c.bound)).toBe(false);
    // every road was far above τmax, so after the clamp all twenty sit at it
    const held = matrixView({ setup, before, so: { tau: after.tau, ants: [], current: null, best: null, evaporated: true, deposits: [deposit], clamp, last: clamp }, building: false }, 10, order);
    expect(held.cells.filter((c) => c.bound)).toHaveLength(20);
    expect(held.cells.filter((c) => c.deposit)).toHaveLength(0);
  });
});

describe('the cities’ numbers', () => {
  const boxes = (labels: ReturnType<typeof placeCityLabels>, font: number) =>
    labels.map((l, city) => {
      const w = String(city + 1).length * font * 0.62 + 2;
      const left = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
      return [left, l.y - font * 0.8, left + w, l.y] as const;
    });
  it.each(['burma14', 'ulysses16', 'ulysses22'])('lie on no other number and no dot, inside the picture: %s', (instance) => {
    const size = { width: 620, height: 468 };
    const places = layoutCities(tspPlaces(tspInstance({ instance, n: 10, seed: 1 })), size, 22).points;
    const labels = placeCityLabels(places, size, 15);
    const placed = boxes(labels, 15);
    placed.forEach((a, i) => {
      expect(a[0] >= 0 && a[1] >= 0 && a[2] <= size.width && a[3] <= size.height, `city ${i + 1} inside`).toBe(true);
      placed.slice(i + 1).forEach((b, j) => expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], `${i + 1} and ${i + j + 2}`).toBe(false));
      places.forEach(([x, y], k) => {
        if (k !== i) expect(a[0] < x + 7 && x - 7 < a[2] && a[1] < y + 7 && y - 7 < a[3], `${i + 1} on the dot of ${k + 1}`).toBe(false);
      });
    });
  });
  it('goes above and to the right of a city where there is room', () => {
    expect(placeCityLabels([[100, 100]], { width: 620, height: 468 }, 15)).toEqual([{ x: 109, y: 103, anchor: 'start' }]);
    // at the right edge, to the left
    expect(placeCityLabels([[615, 100]], { width: 620, height: 468 }, 15)[0]!.anchor).toBe('end');
  });
});
