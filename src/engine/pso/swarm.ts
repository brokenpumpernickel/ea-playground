import type { Algorithm } from '../../run/contract';
import type { Rng } from '../../run/rng';
import { landscapeDefaultEpsilon, landscapeFunctionInfo, landscapeFunctions, landscapeProblem, validateEpsilon, type LandscapeFunction, type LandscapeProblem } from '../landscape';

/**
 * Particle swarm optimisation as the shared run layer sees it (ADR 0011): a cycle is an iteration; its stages are
 * move (a micro-step per particle), evaluate (a micro-step per particle) and share (one act, seen as soon as the stage
 * is entered). The update is synchronous: every particle moves from the bests as they stood at the start of the iteration.
 *
 * v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x), x ← x + v, with fresh r₁, r₂ in [0, 1) for each particle, iteration and
 * dimension, drawn r₁x, r₁y, r₂x, r₂y. Fitness is f where f is maximised and −f where it is minimised: higher is better.
 */

export type PsoVec = readonly [number, number];

/** What can only change by a reset. */
export interface PsoSetup {
  readonly function: LandscapeFunction;
  readonly particles: number;
  /** How the velocities start: uniform in ±range/4 for each dimension, or zero. */
  readonly velocities: 'uniform' | 'zero';
}

export type PsoTopology = 'swarm' | 'ring';
export type PsoBoundary = 'absorb' | 'reflect' | 'fly';
export const psoTopologies: readonly PsoTopology[] = ['swarm', 'ring'];
export const psoBoundaries: readonly PsoBoundary[] = ['absorb', 'reflect', 'fly'];

/** What may change at an iteration boundary. */
export interface PsoParams {
  /** w: the share of its velocity a particle keeps; where it starts when it falls. */
  readonly inertia: number;
  /** Where w ends when it falls. */
  readonly inertiaEnd: number;
  /** Whether w falls in a straight line from `inertia` at the first iteration to `inertiaEnd` at the last. */
  readonly fall: boolean;
  /** c₁: the weight of the cognitive pull, towards the personal best. */
  readonly c1: number;
  /** c₂: the weight of the social pull, towards the neighbourhood best. */
  readonly c2: number;
  readonly topology: PsoTopology;
  readonly boundary: PsoBoundary;
  /** The speed limit per dimension as a share of the range; 0 for none. */
  readonly vmax: number;
  readonly stop: { readonly generationLimit: number; readonly atOptimum: boolean; readonly epsilon: number };
}

export const psoLimits = { minParticles: 2, maxParticles: 60, inertia: 2, c: 4, iterations: 2000 } as const;

export interface PsoBest {
  readonly position: PsoVec;
  readonly fitness: number;
  /** The iteration that found it (0: where the swarm was placed). */
  readonly iteration: number;
  readonly particle: number;
}

export interface PsoState {
  readonly iteration: number;
  readonly x: readonly PsoVec[];
  readonly v: readonly PsoVec[];
  /** Each particle's fitness where it is; null outside the bounds (not evaluated). */
  readonly f: readonly (number | null)[];
  /** The personal bests and their fitness. */
  readonly p: readonly PsoVec[];
  readonly pf: readonly number[];
  /** The particle with the best personal best. Whom each particle follows depends on the topology in force: `followsOf(pf, topology)`. */
  readonly swarmBest: number;
  readonly best: PsoBest;
  /** The mean distance to the swarm's centre, and the mean speed. */
  readonly spread: number;
  readonly speed: number;
  /** The mean fitness of the particles evaluated, and of the personal bests. */
  readonly meanNow: number | null;
  readonly meanBest: number;
  /** How many particles are outside the bounds. */
  readonly outside: number;
}

/** A wall a particle went past: where it is, and for a reflection whether the bounce went past the far wall too. */
export interface PsoWall {
  readonly kind: 'absorb' | 'reflect';
  readonly wall: number;
  readonly beyond: boolean;
}

interface Base {
  readonly stage: string;
  readonly micro: number | null;
}

export interface PsoSetupEvent extends Base {
  readonly kind: 'setup';
}

export interface PsoMoveEvent extends Base {
  readonly kind: 'move';
  readonly stage: 'move';
  readonly micro: number;
  readonly particle: number;
  readonly w: number;
  /** The particle whose personal best is g. */
  readonly follows: number;
  readonly x: PsoVec;
  readonly v: PsoVec;
  readonly p: PsoVec;
  readonly g: PsoVec;
  readonly r1: PsoVec;
  readonly r2: PsoVec;
  /** w·v, c₁·r₁·(p − x) and c₂·r₂·(g − x). */
  readonly inertia: PsoVec;
  readonly cognitive: PsoVec;
  readonly social: PsoVec;
  /** Their sum, before the speed limit. */
  readonly raw: PsoVec;
  /** The speed limit in the function's units; null when there is none. */
  readonly limit: number | null;
  readonly limited: readonly [boolean, boolean];
  /** The new velocity, within the limit. */
  readonly velocity: PsoVec;
  /** x + velocity, before the walls. */
  readonly landed: PsoVec;
  /** Where the particle is now, and its velocity, after the walls. */
  readonly position: PsoVec;
  readonly after: PsoVec;
  readonly walls: readonly [PsoWall | null, PsoWall | null];
}

export interface PsoEvaluateEvent extends Base {
  readonly kind: 'evaluate';
  readonly stage: 'evaluate';
  readonly micro: number;
  readonly particle: number;
  readonly position: PsoVec;
  /** null outside the bounds: not evaluated. */
  readonly fitness: number | null;
  /** The personal best before this evaluation. */
  readonly best: { readonly position: PsoVec; readonly fitness: number };
  readonly improved: boolean;
}

export interface PsoShareEvent extends Base {
  readonly kind: 'share';
  readonly stage: 'share';
  /** Seen as soon as the stage is entered: the share is one act. */
  readonly micro: null;
  readonly before: readonly number[];
  readonly follows: readonly number[];
  readonly swarmBest: number;
  readonly best: PsoBest;
  readonly improvedBest: boolean;
}

export type PsoEvent = PsoSetupEvent | PsoMoveEvent | PsoEvaluateEvent | PsoShareEvent;

/* ------------------------------------------------------------------ the landscape */

const problems = new Map<LandscapeFunction, LandscapeProblem>();
export function psoProblem(fn: LandscapeFunction): LandscapeProblem {
  let problem = problems.get(fn);
  if (!problem) problems.set(fn, (problem = landscapeProblem({ function: fn, representation: 'real', bitsPerVariable: 10 })));
  return problem;
}

const inside = (problem: LandscapeProblem, [x, y]: PsoVec) => {
  const { lo, hi } = problem.info.bounds;
  return x >= lo && x <= hi && y >= lo && y <= hi;
};

/* ------------------------------------------------------------------ the swarm */

/** A personal best is replaced only by a strictly better one. */
const better = (a: number, b: number) => a > b;

/**
 * The particle each one follows: the best personal best in the whole swarm, or on the ring among itself and its two
 * neighbours by number (wrapping round). A tie goes to the lowest-numbered.
 */
export function followsOf(pf: readonly number[], topology: PsoTopology): number[] {
  const n = pf.length;
  const bestOf = (candidates: readonly number[]) => [...candidates].sort((a, b) => a - b).reduce((best, k) => (better(pf[k]!, pf[best]!) ? k : best));
  if (topology === 'swarm') {
    const best = bestOf([...pf.keys()]);
    return pf.map(() => best);
  }
  return pf.map((_, i) => bestOf([...new Set([(i - 1 + n) % n, i, (i + 1) % n])]));
}

/** w at an iteration: constant, or falling in a straight line over the iterations planned. */
export function inertiaAt(params: Pick<PsoParams, 'inertia' | 'inertiaEnd' | 'fall' | 'stop'>, iteration: number): number {
  const last = params.stop.generationLimit;
  if (!params.fall || last <= 1) return params.inertia;
  return params.inertia + ((params.inertiaEnd - params.inertia) * (iteration - 1)) / (last - 1);
}

function measures(x: readonly PsoVec[], v: readonly PsoVec[], f: readonly (number | null)[], pf: readonly number[], problem: LandscapeProblem) {
  const n = x.length;
  const cx = x.reduce((s, q) => s + q[0], 0) / n;
  const cy = x.reduce((s, q) => s + q[1], 0) / n;
  const evaluated = f.filter((q): q is number => q !== null);
  return {
    spread: x.reduce((s, q) => s + Math.hypot(q[0] - cx, q[1] - cy), 0) / n,
    speed: v.reduce((s, q) => s + Math.hypot(q[0], q[1]), 0) / n,
    meanNow: evaluated.length > 0 ? evaluated.reduce((s, q) => s + q, 0) / evaluated.length : null,
    meanBest: pf.reduce((s, q) => s + q, 0) / n,
    outside: x.filter((q) => !inside(problem, q)).length,
  };
}

/** A swarm placed at these points with these velocities, each where it is its own personal best: iteration 0. */
export function swarmStateOf(setup: Pick<PsoSetup, 'function'>, x: readonly PsoVec[], v: readonly PsoVec[]): PsoState {
  const problem = psoProblem(setup.function);
  const f = x.map(([a, b]) => problem.fitnessAt(a, b));
  const swarmBest = followsOf(f, 'swarm')[0]!;
  return {
    iteration: 0,
    x,
    v,
    f,
    p: x,
    pf: f,
    swarmBest,
    best: { position: x[swarmBest]!, fitness: f[swarmBest]!, iteration: 0, particle: swarmBest },
    ...measures(x, v, f, f, problem),
  };
}

function move(state: PsoState, follows: number, i: number, w: number, params: PsoParams, problem: LandscapeProblem, rng: Rng): PsoMoveEvent {
  const { lo, hi } = problem.info.bounds;
  const r1: PsoVec = [rng.next(), rng.next()];
  const r2: PsoVec = [rng.next(), rng.next()];
  const x = state.x[i]!, v = state.v[i]!, p = state.p[i]!;
  const g = state.p[follows]!;
  const pair = (fn: (d: 0 | 1) => number): PsoVec => [fn(0), fn(1)];
  const inertia = pair((d) => w * v[d]);
  const cognitive = pair((d) => params.c1 * r1[d] * (p[d] - x[d]));
  const social = pair((d) => params.c2 * r2[d] * (g[d] - x[d]));
  const raw = pair((d) => inertia[d] + cognitive[d] + social[d]);
  const limit = params.vmax > 0 ? params.vmax * (hi - lo) : null;
  const velocity = pair((d) => (limit === null ? raw[d] : Math.max(-limit, Math.min(limit, raw[d]))));
  const landed = pair((d) => x[d] + velocity[d]);
  const position: [number, number] = [...landed];
  const after: [number, number] = [...velocity];
  const walls: [PsoWall | null, PsoWall | null] = [null, null];
  for (const d of [0, 1] as const) {
    if ((landed[d] >= lo && landed[d] <= hi) || params.boundary === 'fly') continue;
    const wall = landed[d] < lo ? lo : hi;
    if (params.boundary === 'absorb') {
      position[d] = wall;
      after[d] = 0;
      walls[d] = { kind: 'absorb', wall, beyond: false };
    } else {
      // the overshoot comes back off the wall; one of more than the whole range stops at the far wall
      const bounced = 2 * wall - landed[d];
      position[d] = Math.max(lo, Math.min(hi, bounced));
      after[d] = -velocity[d];
      walls[d] = { kind: 'reflect', wall, beyond: bounced < lo || bounced > hi };
    }
  }
  return {
    stage: 'move',
    kind: 'move',
    micro: i + 1,
    particle: i,
    w,
    follows,
    x,
    v,
    p,
    g,
    r1,
    r2,
    inertia,
    cognitive,
    social,
    raw,
    limit,
    limited: [raw[0] !== velocity[0], raw[1] !== velocity[1]],
    velocity,
    landed,
    position,
    after,
    walls,
  };
}

function step(state: PsoState, setup: PsoSetup, params: PsoParams, rng: Rng) {
  const problem = psoProblem(setup.function);
  const iteration = state.iteration + 1;
  const w = inertiaAt(params, iteration);
  const n = state.x.length;
  const events: PsoEvent[] = [];
  // the moves read the swarm as it stood at the start of the iteration, with the topology now in force
  const follows = followsOf(state.pf, params.topology);
  const moves = Array.from({ length: n }, (_, i) => move(state, follows[i]!, i, w, params, problem, rng));
  events.push(...moves);
  for (const m of moves) {
    const fitness = inside(problem, m.position) ? problem.fitnessAt(m.position[0], m.position[1]) : null;
    const best = { position: state.p[m.particle]!, fitness: state.pf[m.particle]! };
    events.push({ stage: 'evaluate', kind: 'evaluate', micro: m.particle + 1, particle: m.particle, position: m.position, fitness, best, improved: fitness !== null && better(fitness, best.fitness) });
  }
  const so = replaySwarm(setup, state, events, params.topology);
  const share = shareOf(state, follows, so.pf, so.p, params.topology, iteration);
  events.push(share);
  const pf = so.pf;
  const next: PsoState = {
    iteration,
    x: so.x,
    v: so.v,
    f: so.f,
    p: so.p,
    pf,
    swarmBest: share.swarmBest,
    best: share.best,
    ...measures(so.x, so.v, so.f, pf, problem),
  };
  const stops = [
    ...(iteration >= params.stop.generationLimit ? ['generation-limit'] : []),
    ...(params.stop.atOptimum && next.best.fitness >= problem.knownOptimumFitness - params.stop.epsilon ? ['optimum'] : []),
  ];
  return { state: next, events, stops };
}

function shareOf(before: PsoState, followed: readonly number[], pf: readonly number[], p: readonly PsoVec[], topology: PsoTopology, iteration: number): PsoShareEvent {
  const follows = followsOf(pf, topology);
  const swarmBest = followsOf(pf, 'swarm')[0]!;
  const improvedBest = better(pf[swarmBest]!, before.best.fitness);
  const best = improvedBest ? { position: p[swarmBest]!, fitness: pf[swarmBest]!, iteration, particle: swarmBest } : before.best;
  return { stage: 'share', kind: 'share', micro: null, before: followed, follows, swarmBest, best, improvedBest };
}

/** An iteration as far as `events` (its events up to some point) have shown it. */
export interface SwarmSoFar {
  readonly x: readonly PsoVec[];
  readonly v: readonly PsoVec[];
  /** Fitness where each particle is: as at the start until it is evaluated again; null once it has moved and until then. */
  readonly f: readonly (number | null)[];
  readonly p: readonly PsoVec[];
  readonly pf: readonly number[];
  readonly follows: readonly number[];
  readonly swarmBest: number;
  readonly best: PsoBest;
  /** The last event shown. */
  readonly last: PsoEvent | null;
}

/** The swarm part of the way through an iteration made with this topology: who follows whom is as at its start until the share. */
export function replaySwarm(_setup: PsoSetup, before: PsoState, events: readonly PsoEvent[], topology: PsoTopology): SwarmSoFar {
  const x = [...before.x], v = [...before.v], f = [...before.f], p = [...before.p], pf = [...before.pf];
  let follows: readonly number[] = followsOf(before.pf, topology), swarmBest = before.swarmBest, best = before.best;
  let last: PsoEvent | null = null;
  for (const event of events) {
    last = event;
    if (event.kind === 'move') {
      x[event.particle] = event.position;
      v[event.particle] = event.after;
      f[event.particle] = null;
    } else if (event.kind === 'evaluate') {
      f[event.particle] = event.fitness;
      if (event.improved) {
        p[event.particle] = event.position;
        pf[event.particle] = event.fitness!;
      }
    } else if (event.kind === 'share') {
      follows = event.follows;
      swarmBest = event.swarmBest;
      best = event.best;
    }
  }
  return { x, v, f, p, pf, follows, swarmBest, best, last };
}

/* ------------------------------------------------------------------ defaults and checks */

export const psoFunctions: readonly LandscapeFunction[] = landscapeFunctions;

/** The setup a function opens with: 20 particles with velocities uniform in ±range/4. */
export function psoSetupOf(fn: LandscapeFunction): PsoSetup {
  return { function: fn, particles: 20, velocities: 'uniform' };
}

/** Clerc's constriction values written as an inertia weight: w = 0.7298, c₁ = c₂ = 1.49618; the swarm; walls absorb; 100 iterations. */
export function psoDefaults(setup: PsoSetup): { params: PsoParams; seed: number } {
  return {
    seed: 1,
    params: {
      inertia: 0.7298,
      inertiaEnd: 0.4,
      fall: false,
      c1: 1.49618,
      c2: 1.49618,
      topology: 'swarm',
      boundary: 'absorb',
      vmax: 0,
      stop: { generationLimit: 100, atOptimum: false, epsilon: landscapeDefaultEpsilon(psoProblem(setup.function)) },
    },
  };
}

const count = (value: number) => value.toLocaleString('en-US');
const inRange = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo && v <= hi;
const wholeIn = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;

export function validatePsoSetup(setup: PsoSetup): string[] {
  const problems: string[] = [];
  if (!landscapeFunctions.includes(setup.function)) problems.push(`The function must be one of ${landscapeFunctions.join(', ')}.`);
  if (!wholeIn(setup.particles, psoLimits.minParticles, psoLimits.maxParticles)) problems.push(`The number of particles must be a whole number from ${psoLimits.minParticles} to ${psoLimits.maxParticles}.`);
  if (setup.velocities !== 'uniform' && setup.velocities !== 'zero') problems.push('The starting velocities must be uniform or zero.');
  return problems;
}

export function validatePsoParams(params: PsoParams): string[] {
  const problems: string[] = [];
  if (!inRange(params.inertia, 0, psoLimits.inertia)) problems.push(`w must be a number from 0 to ${psoLimits.inertia}.`);
  if (!inRange(params.inertiaEnd, 0, psoLimits.inertia)) problems.push(`w at the end must be a number from 0 to ${psoLimits.inertia}.`);
  if (!inRange(params.c1, 0, psoLimits.c)) problems.push(`c₁ must be a number from 0 to ${psoLimits.c}.`);
  if (!inRange(params.c2, 0, psoLimits.c)) problems.push(`c₂ must be a number from 0 to ${psoLimits.c}.`);
  if (!inRange(params.vmax, 0, 1)) problems.push('The speed limit must be a share of the range from 0 (no limit) to 1.');
  if (!psoTopologies.includes(params.topology)) problems.push('The topology must be swarm or ring.');
  if (!psoBoundaries.includes(params.boundary)) problems.push('The boundary rule must be absorb, reflect or fly.');
  if (!wholeIn(params.stop.generationLimit, 1, psoLimits.iterations)) problems.push(`The number of iterations must be a whole number from 1 to ${count(psoLimits.iterations)}.`);
  problems.push(...validateEpsilon(params.stop.epsilon));
  return problems;
}

export const psoAlgorithm: Algorithm<PsoSetup, PsoParams, PsoState, PsoEvent> = {
  start(setup, rng) {
    const { lo, hi } = landscapeFunctionInfo[setup.function].bounds;
    const range = hi - lo;
    const x: PsoVec[] = Array.from({ length: setup.particles }, () => [lo + range * rng.next(), lo + range * rng.next()]);
    const v: PsoVec[] = Array.from({ length: setup.particles }, (): PsoVec => (setup.velocities === 'zero' ? [0, 0] : [(rng.next() - 0.5) * (range / 2), (rng.next() - 0.5) * (range / 2)]));
    return { state: swarmStateOf(setup, x, v), events: [{ stage: 'setup', kind: 'setup', micro: null }] };
  },

  step,

  microStepOf: (event) => event.micro,

  setupDifferences(a, b) {
    return (['function', 'particles', 'velocities'] as const).filter((name) => a[name] !== b[name]);
  },

  warnings(_setup, params) {
    return params.inertia >= 1 && params.vmax === 0 ? ['With w at 1 or more and no speed limit, nothing slows the particles down: expect them to swing ever wider.'] : [];
  },
};
