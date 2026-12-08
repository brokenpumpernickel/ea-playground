import type { Algorithm } from '../../run/contract';
import type { Rng } from '../../run/rng';
import type { LandscapeFunction } from '../landscape';
import type { TourMoveKind } from '../tour-move';
import { tspInstance, type TspOptions } from '../tsp';
import { landscapeWalker } from './landscape-walk';
import { acceptanceChance, temperatureAt, type AnnealRule, type Cooling } from './rules';
import { saurusWalker } from './saurus-walk';
import type { ShapeId, Statistics } from './shapes';
import { tourWalker } from './tour-walk';
import type { AnnealSolution, Comparison, Proposal, Walker, XY } from './walk';

/**
 * Simulated annealing as the shared run layer sees it (ADR 0009): a cycle is a block of moves at one temperature, a
 * stage is one move, and the move's phases are its micro-steps.
 */

/** What can only change by a reset: which example, and on what. */
export type AnnealSetup =
  | {
      readonly problem: 'datasaurus';
      /** One of the ready shapes, or the drawing. */
      readonly target: ShapeId | 'drawing';
      /** Where the points start: the dinosaur, or a shapeless cloud with the same statistics. */
      readonly start: 'dino' | 'cloud';
      /** Whether the drawing is moved and stretched to the statistics (ready shapes always are). */
      readonly fit: boolean;
      /** Strokes drawn by hand. */
      readonly drawing: readonly (readonly XY[])[];
    }
  | { readonly problem: 'landscape'; readonly function: LandscapeFunction }
  | { readonly problem: 'tsp'; readonly map: TspOptions };

/** What may change at a block boundary. */
export interface AnnealParams {
  readonly rule: AnnealRule;
  /** A temperature means something different under each rule, so each keeps its own schedule. */
  readonly cooling: { readonly metropolis: Cooling; readonly fixed: Cooling };
  readonly movesPerBlock: number;
  /** The standard deviation of a normal step (landscape, Datasaurus). */
  readonly step: number;
  /** The move of a tour (TSP). */
  readonly tourMove: TourMoveKind;
  /** The planned number of blocks: the schedule is stretched over them. */
  readonly stop: { readonly generationLimit: number };
}

export const annealLimits = { movesPerBlock: 1000, blocks: 2000, warnMoves: 1_000_000, drawingPoints: 400, step: 100 } as const;

/** Taken and better, equal or worse; refused by the rule; or passed by the rule and refused by the statistics. */
export type MoveOutcome = 'better' | 'equal' | 'worse' | 'refused' | 'stats';
/** How many moves of a block ended each way. */
export type Tally = Readonly<Record<MoveOutcome, number>>;

export interface Best {
  readonly cost: number;
  readonly value: number;
  /** Which move of the run reached it (0: the start). */
  readonly move: number;
  readonly solution: AnnealSolution;
}

export interface AnnealState {
  readonly block: number;
  readonly solution: AnnealSolution;
  readonly cost: number;
  readonly value: number;
  readonly best: Best;
  /** Moves made since the start. */
  readonly moves: number;
  /** The temperature of the block that led here; null at the start and under only-better. */
  readonly temperature: number | null;
  /** This block's moves. */
  readonly tally: Tally;
  /** The places this block's moves went to (landscape only). */
  readonly visited: readonly XY[];
}

interface MoveEvent {
  /** `m1`, `m2` … within the block: every move is a stage of its own. */
  readonly stage: string;
  /** The micro-step of the move that shows this event; null: seen as soon as the move is entered. */
  readonly micro: number | null;
}

export interface ProposeEvent extends MoveEvent {
  readonly phase: 'propose';
  /** 1-based within the block, and within the run. */
  readonly move: number;
  readonly number: number;
  readonly temperature: number | null;
  readonly proposal: Proposal;
}

export interface JudgeEvent extends MoveEvent, Comparison {
  readonly phase: 'judge';
  /** The chance the rule gives this move, and the draw made when that chance is neither 0 nor 1. */
  readonly p: number;
  readonly u: number | null;
  readonly passed: boolean;
}

export interface StatisticsEvent extends MoveEvent {
  readonly phase: 'statistics';
  /** False when the rule had already refused the move, so that there was nothing to check. */
  readonly checked: boolean;
  readonly before: Statistics;
  readonly after: Statistics | null;
  /** Which of the five would read differently; null when not checked. */
  readonly changed: readonly boolean[] | null;
}

export interface ApplyEvent extends MoveEvent {
  readonly phase: 'apply';
  readonly outcome: MoveOutcome;
  /** The solution's value and cost after the move. */
  readonly value: number;
  readonly cost: number;
}

export type AnnealEvent =
  | { readonly stage: 'setup'; readonly micro: null; readonly solution: AnnealSolution; readonly value: number }
  | ProposeEvent
  | JudgeEvent
  | StatisticsEvent
  | ApplyEvent;

const walkers = new WeakMap<AnnealSetup, Walker>();
export function walkerOf(setup: AnnealSetup): Walker {
  let walker = walkers.get(setup);
  if (!walker) {
    walker = setup.problem === 'landscape' ? landscapeWalker(setup.function) : setup.problem === 'tsp' ? tourWalker(setup.map) : saurusWalker(setup);
    walkers.set(setup, walker);
  }
  return walker;
}

/** The temperature block `block` runs at under these parameters; null under only-better, which has none. */
export function blockTemperature(params: AnnealParams, block: number): number | null {
  return params.rule === 'greedy' ? null : temperatureAt(params.cooling[params.rule], block, params.stop.generationLimit);
}

const noTally = (): Record<MoveOutcome, number> => ({ better: 0, equal: 0, worse: 0, refused: 0, stats: 0 });
export const isTaken = (outcome: MoveOutcome) => outcome === 'better' || outcome === 'equal' || outcome === 'worse';

function step(state: AnnealState, setup: AnnealSetup, params: AnnealParams, rng: Rng) {
  const block = state.block + 1;
  const temperature = blockTemperature(params, block);
  const walk = walkerOf(setup).open(state.solution);
  const events: AnnealEvent[] = [];
  const tally = noTally();
  const visited: XY[] = [];
  let best = state.best;
  let moves = state.moves;

  for (let move = 1; move <= params.movesPerBlock; move++) {
    const stage = `m${move}`;
    const proposal = walk.propose(params, rng);
    moves++;
    events.push({ stage, micro: null, phase: 'propose', move, number: moves, temperature, proposal });

    const comparison = walk.compare(proposal);
    const p = acceptanceChance(params.rule, comparison.delta, temperature ?? 0);
    const u = p > 0 && p < 1 ? rng.next() : null;
    const passed = p >= 1 || (u !== null && u < p);
    events.push({ stage, micro: 1, phase: 'judge', ...comparison, p, u, passed });

    // the statistics are a second hurdle, for moves the rule lets through
    const check = walk.check && passed ? walk.check(proposal) : undefined;
    if (walk.check) {
      events.push({ stage, micro: 2, phase: 'statistics', checked: passed, before: walk.statistics!(), after: check?.after ?? null, changed: check?.changed ?? null });
    }
    const outcome: MoveOutcome = !passed ? 'refused' : check?.changed.some(Boolean) ? 'stats' : comparison.delta < 0 ? 'better' : comparison.delta > 0 ? 'worse' : 'equal';
    tally[outcome]++;
    if (isTaken(outcome)) {
      walk.apply(proposal);
      if (proposal.kind === 'place') visited.push(proposal.to);
      if (walk.cost < best.cost) best = { cost: walk.cost, value: walk.value, move: moves, solution: walk.solution() };
    }
    events.push({ stage, micro: walk.check ? 3 : 2, phase: 'apply', outcome, value: walk.value, cost: walk.cost });
  }

  const next: AnnealState = { block, solution: walk.solution(), cost: walk.cost, value: walk.value, best, moves, temperature, tally, visited };
  const stops = block >= params.stop.generationLimit ? ['generation-limit'] : [];
  return { state: next, events, stops };
}

/** The state of a block as far as `events` (its events up to some point) have shown it. */
export interface BlockSoFar {
  readonly solution: AnnealSolution;
  readonly value: number;
  readonly cost: number;
  readonly best: Best;
  readonly moves: number;
  readonly tally: Tally;
  readonly visited: readonly XY[];
  /** The last move shown, as far as it has got. */
  readonly last?: { readonly propose: ProposeEvent; readonly judge?: JudgeEvent; readonly statistics?: StatisticsEvent; readonly apply?: ApplyEvent };
}

export function replayBlock(setup: AnnealSetup, before: AnnealState, events: readonly AnnealEvent[]): BlockSoFar {
  const walk = walkerOf(setup).open(before.solution);
  const tally = noTally();
  const visited: XY[] = [];
  let best = before.best;
  let moves = before.moves;
  let last: { propose: ProposeEvent; judge?: JudgeEvent; statistics?: StatisticsEvent; apply?: ApplyEvent } | undefined;

  for (const event of events) {
    if (event.stage === 'setup' || !('phase' in event)) continue;
    if (event.phase === 'propose') last = { propose: event };
    else if (event.phase === 'judge') last!.judge = event;
    else if (event.phase === 'statistics') last!.statistics = event;
    else {
      last!.apply = event;
      moves++;
      tally[event.outcome]++;
      if (isTaken(event.outcome)) {
        const { proposal } = last!.propose;
        walk.apply(proposal);
        if (proposal.kind === 'place') visited.push(proposal.to);
        if (walk.cost < best.cost) best = { cost: walk.cost, value: walk.value, move: moves, solution: walk.solution() };
      }
    }
  }
  return { solution: walk.solution(), value: walk.value, cost: walk.cost, best, moves, tally, visited, ...(last ? { last } : {}) };
}

/** One significant figure: 203 → 200, 86.5 → 90. */
const roundedToOne = (v: number) => Number(v.toPrecision(1));

export const tspAnnealDefaultMap: TspOptions = { instance: 'berlin52', n: 10, seed: 1 };

const landscapeSettings: Record<string, { step: number; blocks: number; start: number; end: number }> = {
  'single-peak': { step: 0.5, blocks: 100, start: 0.3, end: 0.01 },
  'two-peaks': { step: 1, blocks: 100, start: 0.3, end: 0.01 },
  rastrigin: { step: 0.3, blocks: 200, start: 10, end: 0.1 },
  himmelblau: { step: 0.5, blocks: 100, start: 20, end: 0.1 },
};

export function annealDefaults(setup: AnnealSetup): { params: AnnealParams; seed: number } {
  if (setup.problem === 'datasaurus') {
    return {
      seed: 1,
      params: {
        // the paper's rule: the textbook one is the switch away
        rule: 'fixed',
        cooling: { metropolis: { curve: 'geometric', start: 2, end: 0.005 }, fixed: { curve: 'smooth', start: 0.4, end: 0.01 } },
        movesPerBlock: 1000,
        step: 0.1,
        tourMove: 'inversion',
        stop: { generationLimit: 300 },
      },
    };
  }
  if (setup.problem === 'landscape') {
    const s = landscapeSettings[setup.function]!;
    return {
      seed: 7,
      params: {
        rule: 'metropolis',
        cooling: { metropolis: { curve: 'geometric', start: s.start, end: s.end }, fixed: { curve: 'smooth', start: 0.4, end: 0.01 } },
        movesPerBlock: 20,
        step: s.step,
        tourMove: 'inversion',
        stop: { generationLimit: s.blocks },
      },
    };
  }
  // a temperature is a length here, so it follows the length of the map's roads
  const instance = tspInstance(setup.map);
  const start = roundedToOne((1.4 * instance.optimum) / instance.coordinates.length);
  return {
    seed: 3,
    params: {
      rule: 'metropolis',
      cooling: { metropolis: { curve: 'geometric', start, end: Number((start / 100).toPrecision(1)) }, fixed: { curve: 'geometric', start: 0.4, end: 0.0001 } },
      movesPerBlock: 1000,
      step: 1,
      tourMove: 'inversion',
      stop: { generationLimit: 200 },
    },
  };
}

const wholeFrom1 = (value: number, max: number) => Number.isInteger(value) && value >= 1 && value <= max;
const count = (value: number) => value.toLocaleString('en-US');

export function validateAnnealParams(params: AnnealParams): string[] {
  const problems: string[] = [];
  if (!wholeFrom1(params.movesPerBlock, annealLimits.movesPerBlock)) problems.push(`The moves per block must be a whole number from 1 to ${count(annealLimits.movesPerBlock)}.`);
  if (!wholeFrom1(params.stop.generationLimit, annealLimits.blocks)) problems.push(`The number of blocks must be a whole number from 1 to ${count(annealLimits.blocks)}.`);
  // a step much wider than the picture would seldom find a place inside it
  if (!(params.step > 0 && params.step <= annealLimits.step)) problems.push(`The step size must be a number above 0 and at most ${annealLimits.step}.`);
  for (const [name, cooling] of [['Metropolis', params.cooling.metropolis], ['fixed chance', params.cooling.fixed]] as const) {
    const values = [cooling.start, cooling.end];
    if (!values.every((v) => Number.isFinite(v) && v >= 0)) problems.push(`${name}: the temperatures must be numbers of 0 or more.`);
    else if (cooling.curve === 'geometric' && !values.every((v) => v > 0)) problems.push(`${name}: a geometric schedule needs temperatures above 0.`);
  }
  const fixed = params.cooling.fixed;
  if (fixed.start > 1 || fixed.end > 1) problems.push('The fixed chance is a probability, so its temperatures must be from 0 to 1.');
  return problems;
}

const mapKey = (map: TspOptions) => {
  if (map.instance === 'circle') return `circle:${map.n}`;
  return map.instance === 'random' ? `random:${map.n}:${map.seed}` : map.instance;
};

export const annealAlgorithm: Algorithm<AnnealSetup, AnnealParams, AnnealState, AnnealEvent> = {
  start(setup, rng) {
    const walker = walkerOf(setup);
    const solution = walker.start(rng);
    const { cost, value } = walker.open(solution);
    const state: AnnealState = { block: 0, solution, cost, value, best: { cost, value, move: 0, solution }, moves: 0, temperature: null, tally: noTally(), visited: [] };
    return { state, events: [{ stage: 'setup', micro: null, solution, value }] };
  },

  step,

  microStepOf: (event) => event.micro,

  setupDifferences(a, b) {
    if (a.problem !== b.problem) return ['problem'];
    if (a.problem === 'landscape') return a.function === (b as typeof a).function ? [] : ['function'];
    if (a.problem === 'datasaurus') {
      const other = b as typeof a;
      const drawn = a.target === 'drawing' && other.target === 'drawing';
      return [
        ...(a.target === other.target ? [] : ['target']),
        ...(drawn && JSON.stringify(a.drawing) !== JSON.stringify(other.drawing) ? ['drawing'] : []),
        ...(drawn && a.fit !== other.fit ? ['fit'] : []),
        ...(a.start === other.start ? [] : ['start']),
      ];
    }
    return mapKey(a.map) === mapKey((b as typeof a).map) ? [] : ['map'];
  },

  warnings(_setup, params) {
    const moves = params.movesPerBlock * params.stop.generationLimit;
    return moves > annealLimits.warnMoves ? [`This is a run of ${count(moves)} moves: running to the end may take a while.`] : [];
  },
};
