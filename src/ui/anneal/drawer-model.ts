import {
  annealAlgorithm,
  annealDefaults,
  annealLimits,
  tspLimits,
  type AnnealParams,
  type AnnealRule,
  type AnnealSetup,
  type CoolingCurve,
  type LandscapeFunction,
  type ShapeId,
  type TourMoveKind,
  type XY,
} from '../../engine';
import { exampleSetups } from './examples';
import { count } from './words';

export interface CoolingDraft {
  curve: CoolingCurve;
  start: string;
  end: string;
}

/** The annealing drawer's form: numbers as the typed text, so a half-typed one is a message and not a crash. */
export interface AnnealDraft {
  problem: AnnealSetup['problem'];
  function: LandscapeFunction;
  map: { instance: string; n: string; seed: string };
  target: ShapeId | 'drawing';
  start: 'dino' | 'cloud';
  fit: boolean;
  /** The drawing there is to choose: the drawer cannot change it. */
  drawing: readonly (readonly XY[])[];
  seed: string;
  rule: AnnealRule;
  cooling: { metropolis: CoolingDraft; fixed: CoolingDraft };
  movesPerBlock: string;
  blocks: string;
  step: string;
  tourMove: TourMoveKind;
}

export type AnnealField = 'mapN' | 'mapSeed' | 'seed' | 'movesPerBlock' | 'blocks' | 'step' | `${'metropolis' | 'fixed'}-${'start' | 'end'}`;

const coolingOf = (cooling: AnnealParams['cooling']['fixed']): CoolingDraft => ({ curve: cooling.curve, start: String(cooling.start), end: String(cooling.end) });

/** The fields that change at a block boundary. */
export const paramFields = (params: AnnealParams) => ({
  rule: params.rule,
  cooling: { metropolis: coolingOf(params.cooling.metropolis), fixed: coolingOf(params.cooling.fixed) },
  movesPerBlock: String(params.movesPerBlock),
  blocks: String(params.stop.generationLimit),
  step: String(params.step),
  tourMove: params.tourMove,
});

export function annealDraftOf(setup: AnnealSetup, params: AnnealParams, seed: number, drawing?: { strokes: readonly (readonly XY[])[]; fit: boolean }): AnnealDraft {
  // the examples that are not running show what they would start as
  const land = setup.problem === 'landscape' ? setup : (exampleSetups.landscape as Extract<AnnealSetup, { problem: 'landscape' }>);
  const tour = setup.problem === 'tsp' ? setup : (exampleSetups.tsp as Extract<AnnealSetup, { problem: 'tsp' }>);
  const saurus = setup.problem === 'datasaurus' ? setup : (exampleSetups.datasaurus as Extract<AnnealSetup, { problem: 'datasaurus' }>);
  return {
    problem: setup.problem,
    function: land.function,
    map: { instance: tour.map.instance, n: String(tour.map.n), seed: String(tour.map.seed) },
    target: saurus.target,
    start: saurus.start,
    fit: drawing?.fit ?? saurus.fit,
    drawing: drawing?.strokes ?? saurus.drawing,
    seed: String(seed),
    ...paramFields(params),
  };
}

/** The number a field says, or NaN when it says none (an empty field is not zero). */
const numberOf = (text: string): number => (text.trim() === '' ? NaN : Number(text));
const whole = (text: string, lo: number, hi: number) => {
  const value = numberOf(text);
  return Number.isInteger(value) && value >= lo && value <= hi;
};

const needsN = (instance: string) => instance === 'circle' || instance === 'random';

export function toAnnealSetup(draft: AnnealDraft): AnnealSetup {
  if (draft.problem === 'landscape') return { problem: 'landscape', function: draft.function };
  if (draft.problem === 'datasaurus') return { problem: 'datasaurus', target: draft.target, start: draft.start, fit: draft.fit, drawing: draft.drawing };
  const { instance, n, seed } = draft.map;
  // a map that takes no number of cities or seed of its own keeps the usual ones, whatever the fields say
  return { problem: 'tsp', map: { instance, n: needsN(instance) ? numberOf(n) : 10, seed: instance === 'random' ? numberOf(seed) : 1 } };
}

const toCooling = (draft: CoolingDraft) => ({ curve: draft.curve, start: numberOf(draft.start), end: numberOf(draft.end) });

export const toAnnealParams = (draft: AnnealDraft): AnnealParams => ({
  rule: draft.rule,
  cooling: { metropolis: toCooling(draft.cooling.metropolis), fixed: toCooling(draft.cooling.fixed) },
  movesPerBlock: numberOf(draft.movesPerBlock),
  // a tour takes no step: whatever is left in the field must not spoil the run's parameters
  step: draft.problem === 'tsp' && !(numberOf(draft.step) > 0) ? 1 : numberOf(draft.step),
  tourMove: draft.tourMove,
  stop: { generationLimit: numberOf(draft.blocks) },
});

export function validateAnnealDraft(draft: AnnealDraft): Partial<Record<AnnealField, string>> {
  const errors: Partial<Record<AnnealField, string>> = {};
  if (draft.problem === 'tsp') {
    const { minCities, maxCities } = tspLimits;
    if (needsN(draft.map.instance) && !whole(draft.map.n, minCities, maxCities)) errors.mapN = `The number of cities must be a whole number from ${minCities} to ${maxCities}.`;
    if (draft.map.instance === 'random' && !whole(draft.map.seed, 0, Number.MAX_SAFE_INTEGER)) errors.mapSeed = 'The map’s seed must be a whole number of 0 or more.';
  }
  if (!whole(draft.seed, 0, 4294967295)) errors.seed = 'The seed must be a whole number from 0 to 4294967295.';
  if (!whole(draft.movesPerBlock, 1, annealLimits.movesPerBlock)) errors.movesPerBlock = `Moves per block must be a whole number from 1 to ${count(annealLimits.movesPerBlock)}.`;
  if (!whole(draft.blocks, 1, annealLimits.blocks)) errors.blocks = `The number of blocks must be a whole number from 1 to ${count(annealLimits.blocks)}.`;
  const step = numberOf(draft.step);
  if (draft.problem !== 'tsp' && !(step > 0 && step <= annealLimits.step)) errors.step = `The step size must be a number above 0 and at most ${annealLimits.step}.`;
  for (const rule of ['metropolis', 'fixed'] as const) {
    for (const end of ['start', 'end'] as const) {
      const value = numberOf(draft.cooling[rule][end]);
      if (rule === 'fixed' && !(value >= 0 && value <= 1)) errors[`${rule}-${end}`] = 'A chance must be a number from 0 to 1.';
      else if (!(value >= 0 && Number.isFinite(value))) errors[`${rule}-${end}`] = 'A temperature must be a number of 0 or more.';
      else if (draft.cooling[rule].curve === 'geometric' && value === 0) errors[`${rule}-${end}`] = 'A geometric schedule needs a temperature above 0.';
    }
  }
  return errors;
}

/** Whether the form asks for another scale of the problem: its temperatures, step and length are then its own. */
export function rescales(draft: AnnealDraft, setup: AnnealSetup): boolean {
  return annealAlgorithm.setupDifferences(setup, toAnnealSetup(draft)).some((name) => name === 'problem' || name === 'function' || name === 'map');
}

/** The labels of the settings that differ from the run's and so need a restart. */
export function resetChanges(draft: AnnealDraft, setup: AnnealSetup, seed: number): string[] {
  return [...annealAlgorithm.setupDifferences(setup, toAnnealSetup(draft)), ...(numberOf(draft.seed) !== seed ? ['seed'] : [])];
}

/**
 * Changes a setup field. Another example, function or map brings its own parameters (they are in its units), as the
 * lists on the screen do; going back to the running one brings the run's back.
 */
export function choose(
  draft: AnnealDraft,
  running: { setup: AnnealSetup; params: AnnealParams; seed: number },
  change: Partial<Pick<AnnealDraft, 'problem' | 'function' | 'map' | 'target' | 'start'>>,
): AnnealDraft {
  const next = { ...draft, ...change };
  const examples = change.problem !== undefined && change.problem !== draft.problem;
  const scale = examples || change.function !== undefined || change.map !== undefined;
  // a map half typed is left alone: there is no scale to take from it yet
  if (!scale || (next.problem === 'tsp' && (validateAnnealDraft(next).mapN || validateAnnealDraft(next).mapSeed))) return next;
  const setup = toAnnealSetup(next);
  if (!rescales(next, running.setup)) return { ...next, ...paramFields(running.params), ...(examples ? { seed: String(running.seed) } : {}) };
  const defaults = annealDefaults(setup);
  const rule = examples ? defaults.params.rule : draft.rule;
  return { ...next, ...paramFields({ ...defaults.params, rule }), ...(examples ? { seed: String(defaults.seed) } : {}) };
}

/** Changes the rule, showing the run's temperatures again: text left in a rule that is not shown could not be mended. */
export const chooseRule = (draft: AnnealDraft, rule: AnnealRule, params: AnnealParams): AnnealDraft => ({ ...draft, cooling: paramFields(params).cooling, rule });
