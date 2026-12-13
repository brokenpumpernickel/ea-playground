import { landscapeFunctionInfo, type PsoParams, type PsoSetup, type PsoState, type PsoVec, type SwarmSoFar } from '../../engine';
import { count, sig } from './words';

/** What the landscape needs from the screen. */
export interface LandscapeShown {
  readonly setup: PsoSetup;
  readonly params: PsoParams;
  readonly cycle: number;
  readonly so: SwarmSoFar;
  /** The particle in focus, if any. */
  readonly focus: number | null;
}

/** A particle outside the bounds: drawn at the nearest place on the frame, pointing at it. */
export interface EdgeArrow {
  readonly at: PsoVec;
  /** The direction from the frame to the particle, in the plane (y up), in radians. */
  readonly angle: number;
  readonly distance: number;
}

export interface ParticleMark {
  readonly index: number;
  readonly at: PsoVec;
  readonly inside: boolean;
  /** The tip of its velocity line: where it would go next at this velocity. */
  readonly tip: PsoVec;
  readonly p: PsoVec;
  readonly focus: boolean;
  /** On the ring, the personal best it follows when it is another particle's. */
  readonly follows: { readonly particle: number; readonly at: PsoVec } | null;
  readonly out: EdgeArrow | null;
  /** Its places at the end of up to five iterations before, then now; empty when trails are off. */
  readonly trail: readonly PsoVec[];
}

export interface SwarmLandscapeView {
  readonly particles: readonly ParticleMark[];
  readonly best: PsoVec;
  readonly outside: number;
  readonly sentence: string;
}

export function edgeArrow([x, y]: PsoVec, { lo, hi }: { readonly lo: number; readonly hi: number }): EdgeArrow {
  const at: PsoVec = [Math.max(lo, Math.min(hi, x)), Math.max(lo, Math.min(hi, y))];
  return { at, angle: Math.atan2(y - at[1], x - at[0]), distance: Math.hypot(x - at[0], y - at[1]) };
}

const point = ([x, y]: PsoVec) => `(${sig(x)}, ${sig(y)})`;

export function swarmView(shown: LandscapeShown, stateAt: (iteration: number) => PsoState, trails: boolean): SwarmLandscapeView {
  const info = landscapeFunctionInfo[shown.setup.function];
  const { lo, hi } = info.bounds;
  const so = shown.so;
  const ring = shown.params.topology === 'ring';
  const inside = ([x, y]: PsoVec) => x >= lo && x <= hi && y >= lo && y <= hi;
  // the places at the end of up to five iterations before this one, then where each is now
  const past = trails ? Array.from({ length: Math.min(5, shown.cycle) }, (_, k) => stateAt(shown.cycle - Math.min(5, shown.cycle) + k).x) : [];
  const particles = so.x.map((at, index): ParticleMark => {
    const v = so.v[index]!;
    const followed = so.follows[index]!;
    return {
      index,
      at,
      inside: inside(at),
      tip: [at[0] + v[0], at[1] + v[1]],
      p: so.p[index]!,
      focus: shown.focus === index,
      follows: ring && followed !== index ? { particle: followed, at: so.p[followed]! } : null,
      out: inside(at) ? null : edgeArrow(at, { lo, hi }),
      trail: trails ? [...past.map((x) => x[index]!), at] : [],
    };
  });
  const outside = particles.filter((p) => !p.inside).length;
  const minimised = info.goal === 'minimise';
  const f = minimised ? -so.best.fitness : so.best.fitness;
  const sentence =
    `${info.name}${minimised ? ' (minimised: fitness = −f)' : ''}, brighter for better, with ${count(particles.length)} particles: each a dot with a line for its velocity and a ring for its personal best, joined to it.` +
    (ring ? ' A dashed line joins each particle to the personal best it follows.' : '') +
    (outside > 0 ? ` ${count(outside)} ${outside === 1 ? 'particle is' : 'particles are'} outside the bounds and ${outside === 1 ? 'is' : 'are'} not evaluated there; an arrowhead on the frame points to ${outside === 1 ? 'it' : 'each'}.` : '') +
    ` The best so far, f = ${sig(f)}, is at ${point(so.best.position)}.`;
  return { particles, best: so.best.position, outside, sentence };
}
