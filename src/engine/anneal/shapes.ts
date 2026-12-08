import { dinoPoints } from './dino';
import type { XY } from './walk';

/** The Datasaurus' statistics, and the shapes its points are annealed towards. */

/** Mean x, mean y, standard deviation of x, of y (both with n − 1), and Pearson's r. */
export type Statistics = readonly [meanX: number, meanY: number, sdX: number, sdY: number, r: number];

/** [Σx, Σy, Σx², Σy², Σxy]: enough to give the five statistics, and cheap to change by one point. */
export type Sums = readonly [number, number, number, number, number];

export function sumsOf(points: readonly XY[]): Sums {
  let x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (const [a, b] of points) {
    x += a;
    y += b;
    xx += a * a;
    yy += b * b;
    xy += a * b;
  }
  return [x, y, xx, yy, xy];
}

export function statisticsFromSums([x, y, xx, yy, xy]: Sums, n: number): Statistics {
  const mx = x / n;
  const my = y / n;
  const vx = (xx - n * mx * mx) / (n - 1);
  const vy = (yy - n * my * my) / (n - 1);
  return [mx, my, Math.sqrt(vx), Math.sqrt(vy), (xy - n * mx * my) / (n - 1) / Math.sqrt(vx * vy)];
}

export const statisticsOf = (points: readonly XY[]): Statistics => statisticsFromSums(sumsOf(points), points.length);

/** Two decimals with the further digits cut off, which is how the paper prints the dinosaur's numbers. */
export const cutToTwo = (value: number): number => Math.trunc(value * 100) / 100;

/** A straight piece of a shape, [x1, y1, x2, y2]; a dot is a piece of no length. */
export type Segment = readonly [number, number, number, number];

const through = (points: readonly XY[]): Segment[] => points.slice(1).map((to, i) => [points[i]![0], points[i]![1], to[0], to[1]]);
const around = (count: number, at: (k: number) => XY) => through(Array.from({ length: count + 1 }, (_, k) => at(k)));
const ring = (radius: number) => around(48, (k) => [50 + radius * Math.cos((k / 48) * 2 * Math.PI), 50 + radius * Math.sin((k / 48) * 2 * Math.PI)]);
const star = () => around(10, (k) => {
  const radius = k % 2 ? 17 : 42;
  const angle = Math.PI / 2 + (k * Math.PI) / 5;
  return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)];
});

/** The paper's eleven shapes, in our own coordinates: where each sits does not matter, because it is fitted. */
const shapes = {
  star: ['Star', star],
  circle: ['Circle', () => ring(30)],
  bullseye: ['Bullseye', () => [...ring(16), ...ring(38)]],
  x: ['X', (): Segment[] => [[20, 10, 80, 90], [20, 90, 80, 10]]],
  dots: ['Dots', (): Segment[] => [20, 50, 80].flatMap((x) => [20, 50, 80].map((y): Segment => [x, y, x, y]))],
  hlines: ['Horizontal lines', (): Segment[] => [10, 30, 50, 70, 90].map((y) => [20, y, 80, y])],
  vlines: ['Vertical lines', (): Segment[] => [20, 35, 50, 65, 80].map((x) => [x, 10, x, 90])],
  highlines: ['Two horizontal lines', (): Segment[] => [[15, 30, 85, 30], [15, 70, 85, 70]]],
  widelines: ['Two vertical lines', (): Segment[] => [[30, 10, 30, 90], [70, 10, 70, 90]]],
  // three slanted lines, set off against each other so that the whole has hardly any correlation
  slantup: ['Slanted lines, up', (): Segment[] => [-1, 0, 1].map((k) => [29 - 15 * k, 29 + 15 * k, 71 - 15 * k, 71 + 15 * k])],
  slantdown: ['Slanted lines, down', (): Segment[] => [-1, 0, 1].map((k) => [29 - 15 * k, 71 - 15 * k, 71 - 15 * k, 29 - 15 * k])],
} as const satisfies Record<string, readonly [string, () => Segment[]]>;

export type ShapeId = keyof typeof shapes;
export const shapeIds = Object.keys(shapes) as ShapeId[];
export const shapeName = (id: ShapeId): string => shapes[id][0];
export const shapeSegments = (id: ShapeId): Segment[] => shapes[id][1]();

/** Strokes drawn by hand, as segments; a stroke of one point is a dot. */
export const drawnSegments = (strokes: readonly (readonly XY[])[]): Segment[] =>
  strokes.flatMap((stroke) => (stroke.length > 1 ? through(stroke) : stroke.length === 1 ? [[stroke[0]![0], stroke[0]![1], stroke[0]![0], stroke[0]![1]] as Segment] : []));

/** Points spread evenly along a shape, about one per unit of length and at least one per piece. */
export function spreadAlong(segments: readonly Segment[]): XY[] {
  const points: XY[] = [];
  for (const [ax, ay, bx, by] of segments) {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay)));
    for (let i = 0; i < n; i++) points.push([ax + ((bx - ax) * (i + 0.5)) / n, ay + ((by - ay) * (i + 0.5)) / n]);
  }
  return points;
}

/**
 * Moves and stretches a shape, each axis on its own (no turning or shearing), so that points spread along it have the
 * wanted means and standard deviations, to within two units: stretching changes how much length each part has,
 * and one pass does not chase that. A shape with no extent along an axis goes to the mean of that axis.
 */
export function fitToStatistics(segments: readonly Segment[], want: Statistics): Segment[] {
  const points = spreadAlong(segments);
  const have = statisticsOf(points.length > 1 ? points : [points[0]!, points[0]!]);
  const fit = (v: number, axis: 0 | 1) => want[axis] + (have[axis + 2]! > 1e-9 ? ((v - have[axis]) / have[axis + 2]!) * want[axis + 2]! : 0);
  return segments.map(([ax, ay, bx, by]) => [fit(ax, 0), fit(ay, 1), fit(bx, 0), fit(by, 1)]);
}

/** The nearest place of a shape to a point, and how far it is. */
export function distanceToShape([px, py]: XY, shape: readonly Segment[]): { readonly distance: number; readonly at: XY } {
  let distance = Infinity;
  let x = px;
  let y = py;
  for (const [ax, ay, bx, by] of shape) {
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
    const nx = ax + t * dx;
    const ny = ay + t * dy;
    const d = Math.hypot(px - nx, py - ny);
    if (d < distance) {
      distance = d;
      x = nx;
      y = ny;
    }
  }
  return { distance, at: [x, y] };
}

export const dinoStatistics: Statistics = statisticsOf(dinoPoints);

/** What the points of a Datasaurus run are judged against. */
export function targetOf(setup: { readonly target: ShapeId | 'drawing'; readonly fit: boolean; readonly drawing: readonly (readonly XY[])[] }): Segment[] {
  if (setup.target !== 'drawing') return fitToStatistics(shapeSegments(setup.target), dinoStatistics);
  const drawn = drawnSegments(setup.drawing);
  const [x, y] = dinoStatistics;
  if (drawn.length === 0) return [[x, y, x, y]];
  return setup.fit ? fitToStatistics(drawn, dinoStatistics) : drawn;
}
