import type { Algorithm } from '../../run/contract';
import type { Rng } from '../../run/rng';
import { landscapeFunctionInfo, type LandscapeFunctionInfo } from '../landscape';
import { tspDistance, tspInstance, validateTsp, type TspInstance, type TspOptions } from '../tsp';

/**
 * Ant colony optimisation as the shared run layer sees it (ADR 0010): a cycle is an iteration; its stages are the ants
 * one by one, then evaporation, then the deposit; a micro-step is one choice of an ant, one deposit, or the clamp.
 * Entering an ant's stage shows it at its start; entering evaporation shows it done.
 *
 * Ant System's random-proportional rule (Dorigo and Stützle 2004): an ant at city i goes to an unvisited city j with
 * a chance in proportion to τ(i, j)^α · η(i, j)^β, η = 1 / distance. On a grid of values an ant chooses x, then y,
 * each in proportion to τ^α of its values. Every ant of an iteration reads the pheromone as it was at the start.
 */

/** The functions offered on a grid of values. */
export type AcoFunction = 'two-peaks' | 'rastrigin' | 'himmelblau';
export const acoFunctions: readonly AcoFunction[] = ['two-peaks', 'rastrigin', 'himmelblau'];

/** What can only change by a reset: the problem, the number of ants and the pheromone they start from. */
export type AcoSetup = AcoTspSetup | AcoGridSetup;
export interface AcoTspSetup {
  readonly problem: 'tsp';
  readonly map: TspOptions;
  readonly ants: number;
  readonly tau0: number;
}
export interface AcoGridSetup {
  readonly problem: 'grid';
  readonly function: AcoFunction;
  /** How many values each variable takes, both bounds included. */
  readonly values: number;
  readonly ants: number;
  readonly tau0: number;
}

/** Which solutions lay pheromone after evaporation. */
export type AcoRule = 'all' | 'elitist' | 'ranked' | 'iteration-best' | 'best-so-far';
export const acoRules: readonly AcoRule[] = ['all', 'elitist', 'ranked', 'iteration-best', 'best-so-far'];

/** What may change at an iteration boundary. */
export interface AcoParams {
  /** The weight of the pheromone in a choice. */
  readonly alpha: number;
  /** The weight of the closeness, 1 / distance (maps only). */
  readonly beta: number;
  /** The share of every value that evaporates each iteration. */
  readonly rho: number;
  /** The pheromone a whole solution lays: Q / L on a map, Q × q on a grid. */
  readonly q: number;
  readonly rule: AcoRule;
  /** Elitist: how many times the best so far deposits. */
  readonly elite: number;
  /** n best, ranked: how many of the iteration's ants deposit. */
  readonly ranked: number;
  /** MAX–MIN: hold every value between τmin and τmax after the deposits. */
  readonly bounds: boolean;
  readonly stop: { readonly generationLimit: number; readonly atOptimum: boolean };
}

export const acoLimits = { ants: 100, iterations: 2000, minValues: 8, maxValues: 64, weight: 10, ranked: 100, elite: 100 } as const;
/** λ-branching: a value counts as a branch when it is at least the row's smallest plus this share of its range. */
export const lambdaShare = 0.05;

/** A finished solution: a closed tour of cities, or a grid point [x index, y index]. */
export interface AntSolution {
  readonly ant: number;
  readonly path: readonly number[];
  /** A tour's length, or a grid point's q. */
  readonly value: number;
}

export interface BestSoFar extends AntSolution {
  /** The iteration that found it. */
  readonly iteration: number;
}

export interface AcoState {
  readonly iteration: number;
  /** The pheromone: n × n by rows for a map (the diagonal 0), 2 × N for a grid (x's values, then y's). */
  readonly tau: readonly number[];
  /** The solutions of this iteration's ants, in ant order; none at the start. */
  readonly ants: readonly AntSolution[];
  readonly best: BestSoFar | null;
  readonly iterationBest: number | null;
  readonly mean: number | null;
  /** The bounds the clamp used, when the bounds are on. */
  readonly bounds: { readonly lo: number; readonly hi: number } | null;
  readonly lambda: number;
}

interface Base {
  readonly stage: string;
  readonly micro: number | null;
}

export interface SetupEvent extends Base {
  readonly kind: 'setup';
}

export interface ChoiceEvent extends Base {
  readonly kind: 'choice';
  /** `a1`, `a2` …: every ant is a stage of its own. */
  readonly stage: string;
  readonly micro: number;
  readonly ant: number;
  /** Which variable a grid choice is of (0: x, 1: y); null on a map. */
  readonly row: number | null;
  /** The city the ant chooses from; null on a grid. */
  readonly from: number | null;
  readonly chosen: number;
  /** The draw; null when only one candidate was left. */
  readonly u: number | null;
  /** The ant's path after this choice. */
  readonly path: readonly number[];
  /** Set on the ant's last choice: what its solution is worth. */
  readonly done?: { readonly value: number };
}

export interface EvaporateEvent extends Base {
  readonly kind: 'evaporate';
  readonly stage: 'evaporate';
  /** Seen as soon as the stage is entered: evaporation is one step. */
  readonly micro: null;
  readonly rho: number;
}

export interface DepositEvent extends Base, AntSolution {
  readonly kind: 'deposit';
  readonly stage: 'deposit';
  readonly micro: number;
  /** An ant of this iteration, or the best so far. */
  readonly who: 'ant' | 'best';
  /** The best so far's iteration; null for an ant of this one. */
  readonly iteration: number | null;
  /** The place among this iteration's ants, where the rule ranks them. */
  readonly rank: number | null;
  readonly weight: number;
  /** Added to each of the solution's values (on a map, to both directions of each road). */
  readonly amount: number;
}

export interface ClampEvent extends Base {
  readonly kind: 'clamp';
  readonly stage: 'deposit';
  readonly micro: number;
  readonly lo: number;
  readonly hi: number;
  /** How many values were raised to τmin and lowered to τmax. */
  readonly raised: number;
  readonly lowered: number;
}

export type AcoEvent = SetupEvent | ChoiceEvent | EvaporateEvent | DepositEvent | ClampEvent;

/* ------------------------------------------------------------------ the problems */

export interface TspColony {
  readonly kind: 'tsp';
  readonly instance: TspInstance;
  /** Cities. */
  readonly n: number;
  readonly distance: Float64Array;
  /** Choices an ant makes. */
  readonly steps: number;
  valueOf(path: readonly number[]): number;
  reached(value: number): boolean;
}

export interface GridColony {
  readonly kind: 'grid';
  readonly info: LandscapeFunctionInfo;
  /** Values per variable. */
  readonly n: number;
  /** The values each variable takes, lowest first. */
  readonly values: readonly number[];
  /** Fitness (f, or −f for a minimised function) over all grid points: the worst and the best. */
  readonly lowest: number;
  readonly highest: number;
  readonly steps: 2;
  /** The fitness at a grid point. */
  fitnessOf(path: readonly number[]): number;
  /** q: how far a grid point's fitness is from the worst to the best, 0 to 1. */
  valueOf(path: readonly number[]): number;
  reached(value: number): boolean;
}

export type Colony = TspColony | GridColony;

/** A tour's length is shorter when better; a grid point's q higher. */
export type Direction = 'shorter' | 'higher';

const colonies = new Map<string, Colony>();

function tspColony(map: TspOptions): TspColony {
  const instance = tspInstance(map);
  const n = instance.coordinates.length;
  const distance = Float64Array.from({ length: n * n }, (_, k) => tspDistance(instance.rule, instance.coordinates[Math.floor(k / n)]!, instance.coordinates[k % n]!));
  return {
    kind: 'tsp',
    instance,
    n,
    distance,
    steps: n - 1,
    valueOf(path) {
      let length = 0;
      for (let k = 0; k < path.length; k++) length += distance[path[k]! * n + path[(k + 1) % path.length]!]!;
      return length;
    },
    // a tour read from another city can differ from the optimum's length in the last bits, which is no difference
    reached: (value) => Math.abs(value - instance.optimum) <= 1e-9 * instance.optimum,
  };
}

function gridColony(id: AcoFunction, n: number): GridColony {
  const info = landscapeFunctionInfo[id];
  const { lo, hi } = info.bounds;
  const values = Array.from({ length: n }, (_, i) => (i === n - 1 ? hi : lo + ((hi - lo) * i) / (n - 1)));
  const fitness = new Float64Array(n * n);
  let lowest = Infinity;
  let highest = -Infinity;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const f = info.objective(values[i]!, values[j]!);
      const F = info.goal === 'maximise' ? f : -f;
      fitness[i * n + j] = F;
      lowest = Math.min(lowest, F);
      highest = Math.max(highest, F);
    }
  }
  const fitnessOf = (path: readonly number[]) => fitness[path[0]! * n + path[1]!]!;
  return {
    kind: 'grid',
    info,
    n,
    values,
    lowest,
    highest,
    steps: 2,
    fitnessOf,
    valueOf: (path) => (highest > lowest ? (fitnessOf(path) - lowest) / (highest - lowest) : 1),
    // within ε, a thousandth of the fitness range, of the best grid point
    reached: (value) => value >= 1 - 0.001,
  };
}

/** The problem a setup runs on; made once for each map or function and grid size. */
export function colonyOf(setup: AcoTspSetup): TspColony;
export function colonyOf(setup: AcoGridSetup): GridColony;
export function colonyOf(setup: AcoSetup): Colony;
export function colonyOf(setup: AcoSetup): Colony {
  const key = setup.problem === 'tsp' ? `tsp:${JSON.stringify([setup.map.instance, setup.map.n, setup.map.seed])}` : `grid:${setup.function}:${setup.values}`;
  let colony = colonies.get(key);
  if (!colony) {
    colony = setup.problem === 'tsp' ? tspColony(setup.map) : gridColony(setup.function, setup.values);
    colonies.set(key, colony);
  }
  return colony;
}

export const directionOf = (setup: AcoSetup): Direction => (setup.problem === 'tsp' ? 'shorter' : 'higher');

/** True when a is better than b; values within a billionth of each other are equal. */
export function isBetter(direction: Direction, a: number, b: number): boolean {
  const margin = 1e-9 * Math.max(Math.abs(a), Math.abs(b));
  return direction === 'shorter' ? a < b - margin : a > b + margin;
}

/* ------------------------------------------------------------------ one choice */

export interface Choice {
  /** Which variable a grid choice is of; null on a map. */
  readonly row: number | null;
  /** The city chosen from; null on a grid. */
  readonly from: number | null;
  /** The cities not yet visited, or the variable's values, in order. */
  readonly candidates: readonly number[];
  readonly tau: readonly number[];
  /** 1 / distance; null on a grid. */
  readonly eta: readonly number[] | null;
  /** τ^α · η^β (on a grid, τ^α). */
  readonly weights: readonly number[];
  readonly probabilities: readonly number[];
  /** True when every candidate weighed 0 (the pheromone ran out): they are then equally likely. */
  readonly even: boolean;
}

/** The choice an ant with this path so far faces, from this pheromone. */
export function choiceAt(setup: AcoSetup, tau: readonly number[], params: Pick<AcoParams, 'alpha' | 'beta'>, path: readonly number[]): Choice {
  const colony = colonyOf(setup);
  let row: number | null = null;
  let from: number | null = null;
  let candidates: number[];
  let t: number[];
  let eta: number[] | null = null;
  let weights: number[];
  if (colony.kind === 'tsp') {
    const n = colony.n;
    from = path[path.length - 1]!;
    const seen = new Set(path);
    candidates = [];
    for (let c = 0; c < n; c++) if (!seen.has(c)) candidates.push(c);
    t = candidates.map((c) => tau[from! * n + c]!);
    // two cities in the same place are as close as can be, not infinitely close
    eta = candidates.map((c) => 1 / Math.max(colony.distance[from! * n + c]!, 1e-9));
    weights = candidates.map((_, k) => t[k]! ** params.alpha * eta![k]! ** params.beta);
  } else {
    const n = colony.n;
    row = path.length;
    candidates = Array.from({ length: n }, (_, i) => i);
    t = candidates.map((i) => tau[row! * n + i]!);
    weights = t.map((v) => v ** params.alpha);
  }
  const total = weights.reduce((s, w) => s + w, 0);
  const even = !(total > 0 && Number.isFinite(total));
  const probabilities = even ? weights.map(() => 1 / weights.length) : weights.map((w) => w / total);
  return { row, from, candidates, tau: t, eta, weights, probabilities, even };
}

/** The candidate whose share, counted in order, the draw falls in. */
export function pickIndex(probabilities: readonly number[], u: number): number {
  let sum = 0;
  for (let k = 0; k < probabilities.length; k++) {
    sum += probabilities[k]!;
    if (u < sum) return k;
  }
  return probabilities.length - 1;
}

/* ------------------------------------------------------------------ the pheromone */

/** Evaporation: every value times (1 − ρ). */
export const evaporate = (tau: readonly number[], rho: number): number[] => tau.map((v) => v * (1 - rho));

/** Adds a deposit to the values of a solution: both directions of each road of a tour, or a grid point's x and y values. */
export function addDeposit(setup: AcoSetup, tau: number[], path: readonly number[], amount: number): void {
  const colony = colonyOf(setup);
  if (colony.kind === 'tsp') {
    const n = colony.n;
    for (let k = 0; k < path.length; k++) {
      const a = path[k]!;
      const b = path[(k + 1) % path.length]!;
      tau[a * n + b] = tau[a * n + b]! + amount;
      tau[b * n + a] = tau[b * n + a]! + amount;
    }
  } else {
    tau[path[0]!] = tau[path[0]!]! + amount;
    tau[colony.n + path[1]!] = tau[colony.n + path[1]!]! + amount;
  }
}

/** τmax = Q / (ρ · L_best) and τmin = τmax / (2n); on a grid τmax = Q · q_best / ρ and τmin = τmax / (2N). */
export function boundsFor(setup: AcoSetup, params: Pick<AcoParams, 'q' | 'rho'>, best: number): { lo: number; hi: number } {
  const colony = colonyOf(setup);
  const hi = colony.kind === 'tsp' ? params.q / (params.rho * best) : (params.q * best) / params.rho;
  return { lo: hi / (2 * colony.n), hi };
}

/** Holds every value between the bounds (a map's diagonal stays 0); returns how many moved each way. */
export function clamp(setup: AcoSetup, tau: number[], lo: number, hi: number): { raised: number; lowered: number } {
  const colony = colonyOf(setup);
  let raised = 0;
  let lowered = 0;
  for (let k = 0; k < tau.length; k++) {
    if (colony.kind === 'tsp' && k % (colony.n + 1) === 0) continue;
    if (tau[k]! < lo) {
      tau[k] = lo;
      raised++;
    } else if (tau[k]! > hi) {
      tau[k] = hi;
      lowered++;
    }
  }
  return { raised, lowered };
}

/** One deposit the rule makes, before it is applied. */
export interface PlannedDeposit extends AntSolution {
  readonly who: 'ant' | 'best';
  readonly iteration: number | null;
  readonly rank: number | null;
  readonly weight: number;
  readonly amount: number;
}

/** The iteration's ants from best to worst; equal ones in ant order. */
export function rankAnts(ants: readonly AntSolution[], direction: Direction): AntSolution[] {
  return [...ants].sort((a, b) => (isBetter(direction, a.value, b.value) ? -1 : isBetter(direction, b.value, a.value) ? 1 : a.ant - b.ant));
}

/**
 * The deposits the rule makes, in the order they are applied. A solution of value v lays weight × Q / v on a map and
 * weight × Q × v on a grid.
 * - All ants: each ant once.
 * - Elitist: each ant once, then the best so far e times.
 * - n best, ranked: the best so far n + 1 times, then the iteration's best n ants n, n − 1, … times.
 * - Iteration best: the iteration's best ant once. Best so far: the best so far once.
 */
export function planDeposits(ants: readonly AntSolution[], best: BestSoFar | null, params: AcoParams, direction: Direction): PlannedDeposit[] {
  const unit = (value: number) => (direction === 'shorter' ? params.q / value : params.q * value);
  const ant = (s: AntSolution, rank: number | null, weight: number): PlannedDeposit => ({ who: 'ant', ant: s.ant, path: s.path, value: s.value, iteration: null, rank, weight, amount: weight * unit(s.value) });
  const elite = (weight: number): PlannedDeposit[] => (best ? [{ who: 'best', ant: best.ant, path: best.path, value: best.value, iteration: best.iteration, rank: null, weight, amount: weight * unit(best.value) }] : []);
  const ranked = rankAnts(ants, direction);
  switch (params.rule) {
    case 'all':
      return ants.map((s) => ant(s, null, 1));
    case 'elitist':
      return [...ants.map((s) => ant(s, null, 1)), ...elite(params.elite)];
    case 'ranked':
      return [...elite(params.ranked + 1), ...ranked.slice(0, params.ranked).map((s, r) => ant(s, r + 1, params.ranked - r))];
    case 'iteration-best':
      return ranked.length > 0 ? [ant(ranked[0]!, 1, 1)] : [];
    case 'best-so-far':
      return elite(1);
  }
}

/** The λ-branching factor: for each row, the values at or above its smallest plus 5% of its range, averaged over the rows. */
export function lambdaBranching(setup: AcoSetup, tau: readonly number[]): number {
  const n = setup.problem === 'tsp' ? Math.round(Math.sqrt(tau.length)) : tau.length / 2;
  const rows: number[][] =
    setup.problem === 'tsp'
      ? Array.from({ length: n }, (_, i) => Array.from({ length: n - 1 }, (_, k) => tau[i * n + (k < i ? k : k + 1)]!))
      : [tau.slice(0, n), tau.slice(n)];
  let sum = 0;
  for (const row of rows) {
    const lo = Math.min(...row);
    const hi = Math.max(...row);
    const at = lo + lambdaShare * (hi - lo);
    // equal values stay equal after rounding: a row of one value counts every entry
    sum += row.filter((v) => v >= at - 1e-12 * Math.abs(at)).length;
  }
  return sum / rows.length;
}

/* ------------------------------------------------------------------ an iteration */

function startTau(setup: AcoSetup): number[] {
  const colony = colonyOf(setup);
  if (colony.kind === 'grid') return Array.from({ length: 2 * colony.n }, () => setup.tau0);
  return Array.from({ length: colony.n * colony.n }, (_, k) => (k % (colony.n + 1) === 0 ? 0 : setup.tau0));
}

/** The pheromone after the ants of an iteration: evaporated, the deposits added, the bounds applied. */
function settle(setup: AcoSetup, tau: readonly number[], events: readonly AcoEvent[]): number[] {
  let next = [...tau];
  for (const event of events) {
    if (event.kind === 'evaporate') next = evaporate(next, event.rho);
    else if (event.kind === 'deposit') addDeposit(setup, next, event.path, event.amount);
    else if (event.kind === 'clamp') clamp(setup, next, event.lo, event.hi);
  }
  return next;
}

function step(state: AcoState, setup: AcoSetup, params: AcoParams, rng: Rng) {
  const colony = colonyOf(setup);
  const direction = directionOf(setup);
  const iteration = state.iteration + 1;
  const events: AcoEvent[] = [];
  const ants: AntSolution[] = [];

  for (let a = 1; a <= setup.ants; a++) {
    const stage = `a${a}`;
    // ant k starts at city k, wrapping round: no draw
    const path: number[] = colony.kind === 'tsp' ? [(a - 1) % colony.n] : [];
    for (let c = 1; c <= colony.steps; c++) {
      const choice = choiceAt(setup, state.tau, params, path);
      const u = choice.candidates.length > 1 ? rng.next() : null;
      const chosen = choice.candidates[u === null ? 0 : pickIndex(choice.probabilities, u)]!;
      path.push(chosen);
      const last = c === colony.steps;
      const value = last ? colony.valueOf(path) : 0;
      events.push({ stage, kind: 'choice', micro: c, ant: a, row: choice.row, from: choice.from, chosen, u, path: [...path], ...(last ? { done: { value } } : {}) });
      if (last) ants.push({ ant: a, path: [...path], value });
    }
  }

  // the best so far is brought up to date before the deposit, so the rules that use it use this iteration's
  const top = rankAnts(ants, direction)[0];
  const best: BestSoFar | null = top && (!state.best || isBetter(direction, top.value, state.best.value)) ? { ...top, iteration } : state.best;

  events.push({ stage: 'evaporate', kind: 'evaporate', micro: null, rho: params.rho });
  const planned = planDeposits(ants, best, params, direction);
  planned.forEach((deposit, k) => events.push({ stage: 'deposit', kind: 'deposit', micro: k + 1, ...deposit }));
  const tau = settle(setup, state.tau, events);
  let bounds: AcoState['bounds'] = null;
  if (params.bounds && best) {
    bounds = boundsFor(setup, params, best.value);
    const moved = clamp(setup, tau, bounds.lo, bounds.hi);
    events.push({ stage: 'deposit', kind: 'clamp', micro: planned.length + 1, ...bounds, ...moved });
  }

  const values = ants.map((s) => s.value);
  const next: AcoState = {
    iteration,
    tau,
    ants,
    best,
    iterationBest: top ? top.value : null,
    mean: values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : null,
    bounds,
    lambda: lambdaBranching(setup, tau),
  };
  const stops = [...(iteration >= params.stop.generationLimit ? ['generation-limit'] : []), ...(params.stop.atOptimum && best && colony.reached(best.value) ? ['optimum'] : [])];
  return { state: next, events, stops };
}

/** An iteration as far as `events` (its events up to some point) have shown it. */
export interface IterationSoFar {
  /** The pheromone as it stands: as at the start while the ants choose. */
  readonly tau: readonly number[];
  /** The ants that have finished. */
  readonly ants: readonly AntSolution[];
  /** The ant choosing, and its path so far. */
  readonly current: { readonly ant: number; readonly path: readonly number[] } | null;
  /** The best so far, as soon as every ant has finished. */
  readonly best: BestSoFar | null;
  readonly evaporated: boolean;
  readonly deposits: readonly DepositEvent[];
  readonly clamp: ClampEvent | null;
  /** The last event shown. */
  readonly last: AcoEvent | null;
}

export function replayIteration(setup: AcoSetup, before: AcoState, events: readonly AcoEvent[]): IterationSoFar {
  const ants: AntSolution[] = [];
  const deposits: DepositEvent[] = [];
  let current: IterationSoFar['current'] = null;
  let evaporated = false;
  let clamped: ClampEvent | null = null;
  let best = before.best;
  let last: AcoEvent | null = null;
  for (const event of events) {
    last = event;
    if (event.kind === 'choice') {
      current = event.done ? null : { ant: event.ant, path: event.path };
      if (event.done) ants.push({ ant: event.ant, path: event.path, value: event.done.value });
    } else if (event.kind === 'evaporate') {
      evaporated = true;
      const top = rankAnts(ants, directionOf(setup))[0];
      if (top && (!best || isBetter(directionOf(setup), top.value, best.value))) best = { ...top, iteration: before.iteration + 1 };
    } else if (event.kind === 'deposit') deposits.push(event);
    else if (event.kind === 'clamp') clamped = event;
  }
  return { tau: evaporated ? settle(setup, before.tau, events) : before.tau, ants, current, best, evaporated, deposits, clamp: clamped, last };
}

/* ------------------------------------------------------------------ defaults and checks */

/** The setup an example opens with: one ant per city on a map and τ0 = m / L_nn; 41 values, 20 ants and τ0 = 1 on a grid. */
export function acoSetupOf(problem: 'tsp', map: TspOptions): AcoTspSetup;
export function acoSetupOf(problem: 'grid', fn: AcoFunction): AcoGridSetup;
export function acoSetupOf(problem: 'tsp' | 'grid', what: TspOptions | AcoFunction): AcoSetup {
  if (problem === 'grid') return { problem: 'grid', function: what as AcoFunction, values: 41, ants: 20, tau0: 1 };
  const instance = tspInstance(what as TspOptions);
  const ants = instance.coordinates.length;
  return { problem: 'tsp', map: what as TspOptions, ants, tau0: ants / instance.nearestNeighbour.length };
}

/** τ0 by default: m / L_nn on a map and 1 on a grid; with the MAX–MIN bounds, τmax of the nearest-neighbour tour, 1 / (ρ · L_nn) (grid: Q / ρ). */
export function defaultTau0(setup: AcoSetup, params: Pick<AcoParams, 'q' | 'rho' | 'bounds'>): number {
  if (setup.problem === 'grid') return params.bounds ? params.q / params.rho : 1;
  const nn = tspInstance(setup.map).nearestNeighbour.length;
  return params.bounds ? params.q / (params.rho * nn) : setup.ants / nn;
}

export function acoDefaults(setup: AcoSetup): { params: AcoParams; seed: number } {
  if (setup.problem === 'grid') {
    return { seed: 1, params: { alpha: 1, beta: 2, rho: 0.1, q: 1, rule: 'all', elite: 5, ranked: 6, bounds: false, stop: { generationLimit: 50, atOptimum: false } } };
  }
  const n = tspInstance(setup.map).coordinates.length;
  return { seed: 1, params: { alpha: 1, beta: 2, rho: 0.5, q: 1, rule: 'all', elite: n, ranked: 6, bounds: false, stop: { generationLimit: n > 30 ? 200 : 100, atOptimum: false } } };
}

const count = (value: number) => value.toLocaleString('en-US');
const inRange = (v: number, lo: number, hi: number) => Number.isFinite(v) && v >= lo && v <= hi;
const wholeIn = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;

export function validateAcoParams(params: AcoParams): string[] {
  const problems: string[] = [];
  if (!inRange(params.alpha, 0, acoLimits.weight)) problems.push(`α must be a number from 0 to ${acoLimits.weight}.`);
  if (!inRange(params.beta, 0, acoLimits.weight)) problems.push(`β must be a number from 0 to ${acoLimits.weight}.`);
  if (!(Number.isFinite(params.rho) && params.rho > 0 && params.rho <= 1)) problems.push('ρ must be a number above 0 and at most 1.');
  if (!(Number.isFinite(params.q) && params.q > 0)) problems.push('Q must be a number above 0.');
  if (!inRange(params.elite, 0, acoLimits.elite)) problems.push(`e (how many times the best so far deposits) must be a number from 0 to ${acoLimits.elite}.`);
  if (!wholeIn(params.ranked, 1, acoLimits.ranked)) problems.push(`n (the number of ranked ants) must be a whole number from 1 to ${acoLimits.ranked}.`);
  if (!wholeIn(params.stop.generationLimit, 1, acoLimits.iterations)) problems.push(`The number of iterations must be a whole number from 1 to ${count(acoLimits.iterations)}.`);
  return problems;
}

export function validateAcoSetup(setup: AcoSetup): string[] {
  const problems: string[] = setup.problem === 'tsp' ? validateTsp(setup.map) : [];
  if (setup.problem === 'grid' && !acoFunctions.includes(setup.function)) problems.push(`The function must be one of ${acoFunctions.join(', ')}.`);
  if (setup.problem === 'grid' && !wholeIn(setup.values, acoLimits.minValues, acoLimits.maxValues)) problems.push(`The number of values per variable must be a whole number from ${acoLimits.minValues} to ${acoLimits.maxValues}.`);
  if (!wholeIn(setup.ants, 1, acoLimits.ants)) problems.push(`The number of ants must be a whole number from 1 to ${acoLimits.ants}.`);
  if (!(Number.isFinite(setup.tau0) && setup.tau0 > 0)) problems.push('The starting pheromone τ0 must be a number above 0.');
  return problems;
}

const mapKey = (map: TspOptions) => {
  if (map.instance === 'circle') return `circle:${map.n}`;
  return map.instance === 'random' ? `random:${map.n}:${map.seed}` : map.instance;
};

export const acoAlgorithm: Algorithm<AcoSetup, AcoParams, AcoState, AcoEvent> = {
  start(setup) {
    const tau = startTau(setup);
    const state: AcoState = { iteration: 0, tau, ants: [], best: null, iterationBest: null, mean: null, bounds: null, lambda: lambdaBranching(setup, tau) };
    return { state, events: [{ stage: 'setup', kind: 'setup', micro: null }] };
  },

  step,

  microStepOf: (event) => event.micro,

  setupDifferences(a, b) {
    if (a.problem !== b.problem) return ['problem'];
    const names: string[] = [];
    if (a.problem === 'tsp' && mapKey(a.map) !== mapKey((b as typeof a).map)) names.push('map');
    if (a.problem === 'grid') {
      const other = b as typeof a;
      if (a.function !== other.function) names.push('function');
      if (a.values !== other.values) names.push('values');
    }
    if (a.ants !== b.ants) names.push('ants');
    if (a.tau0 !== b.tau0) names.push('tau0');
    return names;
  },

  warnings(setup, params) {
    return params.rule === 'ranked' && setup.ants < params.ranked ? [`There are only ${setup.ants} ants, so all of them deposit under “n best, ranked” (n = ${params.ranked}).`] : [];
  },
};
