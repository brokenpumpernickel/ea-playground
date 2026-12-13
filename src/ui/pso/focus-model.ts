import { landscapeFunctionInfo, type PsoEvaluateEvent, type PsoMoveEvent, type PsoSetup, type PsoVec, type SwarmSoFar } from '../../engine';
import { sig } from './words';

/** The drawing area of the middle panel, in pixels. */
export const focusBox = { width: 584, height: 468, margin: 44 } as const;

export type Pixel = readonly [number, number];

/** A zoomed frame: the plane's points to pixels at one scale for both axes (y up in the plane, down on the screen). */
export interface Frame {
  /** Pixels per unit of the plane. */
  readonly scale: number;
  at(p: PsoVec): Pixel;
}

/** Fits every point into the box with a margin, at the same scale both ways; a single point (or none apart) is shown at a scale of 40 pixels per unit. */
export function frameFor(points: readonly PsoVec[], box: { readonly width: number; readonly height: number; readonly margin: number } = focusBox): Frame {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0);
  const scale = span > 1e-9 ? Math.min((box.width - 2 * box.margin) / Math.max(x1 - x0, 1e-9), (box.height - 2 * box.margin) / Math.max(y1 - y0, 1e-9)) : 40;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { scale, at: ([x, y]) => [box.width / 2 + (x - cx) * scale, box.height / 2 - (y - cy) * scale] };
}

/** The scale bar: the largest 1, 2 or 5 × 10ᵏ that is at most `most` pixels long. */
export function scaleBar(scale: number, most = 120): { readonly unit: number; readonly pixels: number; readonly text: string } {
  const raw = most / scale;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const unit = [5, 2, 1].map((m) => m * magnitude).find((u) => u <= raw * (1 + 1e-12))!;
  return { unit, pixels: unit * scale, text: sig(unit) };
}

const add = (a: PsoVec, b: PsoVec): PsoVec => [a[0] + b[0], a[1] + b[1]];
const length = (v: PsoVec) => Math.hypot(v[0], v[1]);

export interface Arrow {
  readonly part: 'inertia' | 'cognitive' | 'social' | 'velocity';
  readonly from: PsoVec;
  readonly to: PsoVec;
  readonly length: number;
  /** The label beside the arrow. */
  readonly text: string;
}

export interface MoveFocus {
  readonly kind: 'move';
  readonly particle: number;
  readonly frame: Frame;
  /** The parts head to tail from x: w·v, then the cognitive pull, then the social pull; a part of length 0 is left out. Then the new velocity from x. */
  readonly arrows: readonly Arrow[];
  readonly x: PsoVec;
  readonly p: PsoVec;
  readonly g: PsoVec;
  /** The particle whose personal best g is. */
  readonly follows: number;
  /** x + v, before the walls, and where the particle is now. */
  readonly landed: PsoVec;
  readonly position: PsoVec;
  /** Where the parts' sum would have taken it without the speed limit; null when the limit did not act. */
  readonly unlimited: PsoVec | null;
  /** The walls in view, as the lines x = value or y = value. */
  readonly walls: readonly { readonly axis: 'x' | 'y'; readonly value: number }[];
  /** A wall acted: the particle landed outside and was put back. */
  readonly walled: boolean;
  /** p and x are the same place on the screen (fewer than 14 pixels apart). */
  readonly pAtX: boolean;
  readonly bar: ReturnType<typeof scaleBar>;
}

export interface EvaluateFocus {
  readonly kind: 'evaluate';
  readonly particle: number;
  readonly frame: Frame;
  /** Where it was at the start of the iteration, and where it is now. */
  readonly from: PsoVec;
  readonly to: PsoVec;
  /** Its personal best before this evaluation. */
  readonly best: PsoVec;
  readonly improved: boolean;
  /** Outside the bounds: not evaluated. */
  readonly outside: boolean;
  readonly bar: ReturnType<typeof scaleBar>;
}

export interface FollowerNode {
  readonly particle: number;
  readonly at: Pixel;
  /** Whose personal best it follows. */
  readonly follows: number;
  /** Its personal best is followed by some particle (itself included). */
  readonly lead: boolean;
  /** It follows another particle's than before this share. */
  readonly changed: boolean;
}

export interface FollowersFocus {
  readonly kind: 'followers';
  readonly nodes: readonly FollowerNode[];
  /** How many personal bests are followed. */
  readonly leads: number;
  /** Set in the share: how many follow another particle's best than before. */
  readonly changes: number | null;
}

export type Focus = MoveFocus | EvaluateFocus | FollowersFocus;

/** One particle's move, zoomed to every point it involves. */
export function moveFocus(setup: PsoSetup, m: PsoMoveEvent): MoveFocus {
  const { lo, hi } = landscapeFunctionInfo[setup.function].bounds;
  const a = add(m.x, m.inertia);
  const b = add(a, m.cognitive);
  const c = add(b, m.social);
  const unlimited = m.limited.some(Boolean) ? c : null;
  const frame = frameFor([m.x, a, b, c, m.p, m.g, m.landed, m.position]);
  const parts: Arrow[] = [
    { part: 'inertia', from: m.x, to: a, length: length(m.inertia), text: `w·v ${sig(length(m.inertia))}` },
    { part: 'cognitive', from: a, to: b, length: length(m.cognitive), text: `cognitive ${sig(length(m.cognitive))}` },
    { part: 'social', from: b, to: c, length: length(m.social), text: `social ${sig(length(m.social))}` },
  ];
  const arrows = [...parts.filter((arrow) => arrow.length > 1e-12), { part: 'velocity' as const, from: m.x, to: add(m.x, m.velocity), length: length(m.velocity), text: `new v ${sig(length(m.velocity))}` }];
  const [px, py] = frame.at(m.p);
  const [xx, xy] = frame.at(m.x);
  const inView = (value: number, axis: 'x' | 'y') => {
    const pixel = axis === 'x' ? frame.at([value, 0])[0] : frame.at([0, value])[1];
    return pixel > 0 && pixel < (axis === 'x' ? focusBox.width : focusBox.height);
  };
  const walls = (['x', 'y'] as const).flatMap((axis) => [lo, hi].filter((value) => inView(value, axis)).map((value) => ({ axis, value })));
  return {
    kind: 'move',
    particle: m.particle,
    frame,
    arrows,
    x: m.x,
    p: m.p,
    g: m.g,
    follows: m.follows,
    landed: m.landed,
    position: m.position,
    unlimited,
    walls,
    walled: m.walls.some((w) => w !== null),
    pAtX: Math.hypot(px - xx, py - xy) < 14,
    bar: scaleBar(frame.scale),
  };
}

/** One particle's evaluation: the move it made this iteration, and its personal best kept or moved. */
export function evaluateFocus(e: PsoEvaluateEvent, m: PsoMoveEvent): EvaluateFocus {
  const frame = frameFor([m.x, e.position, e.best.position]);
  return { kind: 'evaluate', particle: e.particle, frame, from: m.x, to: e.position, best: e.best.position, improved: e.improved, outside: e.fitness === null, bar: scaleBar(frame.scale) };
}

/** The particles round a circle, number 1 at the top and on clockwise, each with whose personal best it follows. */
export function followersFocus(follows: readonly number[], before: readonly number[] | null, centre: Pixel = [focusBox.width / 2, focusBox.height / 2 + 6], radius = 182): FollowersFocus {
  const n = follows.length;
  const leads = new Set(follows);
  const nodes = follows.map((g, i): FollowerNode => {
    const angle = (2 * Math.PI * i) / n;
    return { particle: i, at: [centre[0] + radius * Math.sin(angle), centre[1] - radius * Math.cos(angle)], follows: g, lead: leads.has(i), changed: before !== null && before[i] !== g };
  });
  return { kind: 'followers', nodes, leads: leads.size, changes: before === null ? null : nodes.filter((node) => node.changed).length };
}

/** What the middle panel shows at the cursor. */
export function focusAt(shown: { readonly setup: PsoSetup; readonly stage: string; readonly focus: number | null; readonly so: SwarmSoFar; readonly events: readonly import('../../engine').PsoEvent[] }): Focus {
  const moves = shown.events.filter((e): e is PsoMoveEvent => e.kind === 'move');
  if (shown.focus !== null && shown.stage === 'move') return moveFocus(shown.setup, moves[shown.focus]!);
  if (shown.focus !== null && shown.stage === 'evaluate') {
    const e = shown.events.find((event): event is PsoEvaluateEvent => event.kind === 'evaluate' && event.particle === shown.focus)!;
    return evaluateFocus(e, moves[shown.focus]!);
  }
  const share = shown.stage === 'share' ? shown.events.find((e) => e.kind === 'share') : undefined;
  return followersFocus(shown.so.follows, share?.kind === 'share' ? share.before : null);
}
