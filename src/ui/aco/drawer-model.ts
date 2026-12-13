import { acoAlgorithm, acoDefaults, acoLimits, acoSetupOf, defaultTau0, tspLimits, type AcoFunction, type AcoParams, type AcoRule, type AcoSetup } from '../../engine';
import { exampleSetups } from './examples';
import { count } from './words';

/** The colony drawer's form: numbers as the typed text, so a half-typed one is a message and not a crash. */
export interface AcoDraft {
  problem: AcoSetup['problem'];
  map: { instance: string; n: string; seed: string };
  function: AcoFunction;
  values: string;
  ants: string;
  tau0: string;
  seed: string;
  alpha: string;
  beta: string;
  rho: string;
  q: string;
  rule: AcoRule;
  elite: string;
  ranked: string;
  bounds: boolean;
  iterations: string;
  atOptimum: boolean;
}

export type AcoField = 'mapN' | 'mapSeed' | 'values' | 'ants' | 'tau0' | 'seed' | 'alpha' | 'beta' | 'rho' | 'q' | 'elite' | 'ranked' | 'iterations';

/** The fields that change at an iteration boundary. */
export const paramFields = (params: AcoParams) => ({
  alpha: String(params.alpha),
  beta: String(params.beta),
  rho: String(params.rho),
  q: String(params.q),
  rule: params.rule,
  elite: String(params.elite),
  ranked: String(params.ranked),
  bounds: params.bounds,
  iterations: String(params.stop.generationLimit),
  atOptimum: params.stop.atOptimum,
});

const setupFields = (setup: AcoSetup) => ({ ants: String(setup.ants), tau0: String(setup.tau0), ...(setup.problem === 'grid' ? { values: String(setup.values) } : {}) });

export function acoDraftOf(setup: AcoSetup, params: AcoParams, seed: number): AcoDraft {
  // the example that is not running shows what it would start as
  const tour = setup.problem === 'tsp' ? setup : (exampleSetups.tsp as Extract<AcoSetup, { problem: 'tsp' }>);
  const grid = setup.problem === 'grid' ? setup : (exampleSetups.grid as Extract<AcoSetup, { problem: 'grid' }>);
  return {
    problem: setup.problem,
    map: { instance: tour.map.instance, n: String(tour.map.n), seed: String(tour.map.seed) },
    function: grid.function,
    values: String(grid.values),
    ...setupFields(setup),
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

export function toAcoSetup(draft: AcoDraft): AcoSetup {
  const ants = numberOf(draft.ants);
  const tau0 = numberOf(draft.tau0);
  if (draft.problem === 'grid') return { problem: 'grid', function: draft.function, values: numberOf(draft.values), ants, tau0 };
  const { instance, n, seed } = draft.map;
  // a map that takes no number of cities or seed of its own keeps the usual ones, whatever the fields say
  return { problem: 'tsp', map: { instance, n: needsN(instance) ? numberOf(n) : 10, seed: instance === 'random' ? numberOf(seed) : 1 }, ants, tau0 };
}

export const toAcoParams = (draft: AcoDraft): AcoParams => ({
  alpha: numberOf(draft.alpha),
  beta: numberOf(draft.beta),
  rho: numberOf(draft.rho),
  q: numberOf(draft.q),
  rule: draft.rule,
  elite: numberOf(draft.elite),
  ranked: numberOf(draft.ranked),
  bounds: draft.bounds,
  stop: { generationLimit: numberOf(draft.iterations), atOptimum: draft.atOptimum },
});

export function validateAcoDraft(draft: AcoDraft): Partial<Record<AcoField, string>> {
  const errors: Partial<Record<AcoField, string>> = {};
  if (draft.problem === 'tsp') {
    const { minCities, maxCities } = tspLimits;
    if (needsN(draft.map.instance) && !whole(draft.map.n, minCities, maxCities)) errors.mapN = `The number of cities must be a whole number from ${minCities} to ${maxCities}.`;
    if (draft.map.instance === 'random' && !whole(draft.map.seed, 0, Number.MAX_SAFE_INTEGER)) errors.mapSeed = 'The map’s seed must be a whole number of 0 or more.';
  } else if (!whole(draft.values, acoLimits.minValues, acoLimits.maxValues)) {
    errors.values = `The number of values must be a whole number from ${acoLimits.minValues} to ${acoLimits.maxValues}.`;
  }
  if (!whole(draft.ants, 1, acoLimits.ants)) errors.ants = `The number of ants must be a whole number from 1 to ${acoLimits.ants}.`;
  if (!(numberOf(draft.tau0) > 0 && Number.isFinite(numberOf(draft.tau0)))) errors.tau0 = 'τ0 must be a number above 0.';
  if (!whole(draft.seed, 0, 4294967295)) errors.seed = 'The seed must be a whole number from 0 to 4294967295.';
  const weight = (text: string) => numberOf(text) >= 0 && numberOf(text) <= acoLimits.weight;
  if (!weight(draft.alpha)) errors.alpha = `α must be a number from 0 to ${acoLimits.weight}.`;
  if (!weight(draft.beta)) errors.beta = `β must be a number from 0 to ${acoLimits.weight}.`;
  if (!(numberOf(draft.rho) > 0 && numberOf(draft.rho) <= 1)) errors.rho = 'ρ must be a number above 0 and at most 1.';
  if (!(numberOf(draft.q) > 0 && Number.isFinite(numberOf(draft.q)))) errors.q = 'Q must be a number above 0.';
  if (!(numberOf(draft.elite) >= 0 && numberOf(draft.elite) <= acoLimits.elite)) errors.elite = `e must be a number from 0 to ${acoLimits.elite}.`;
  if (!whole(draft.ranked, 1, acoLimits.ranked)) errors.ranked = `n must be a whole number from 1 to ${acoLimits.ranked}.`;
  if (!whole(draft.iterations, 1, acoLimits.iterations)) errors.iterations = `The number of iterations must be a whole number from 1 to ${count(acoLimits.iterations)}.`;
  return errors;
}

const setupErrors: readonly AcoField[] = ['mapN', 'mapSeed', 'values', 'ants', 'tau0', 'seed'];
/** Whether a field's error is in the setup (which waits for a restart) rather than in the parameters. */
export const isSetupField = (field: string): boolean => setupErrors.includes(field as AcoField);

/** Whether the form is on another problem: another example, map or function, whose parameters are its own. */
export function rescales(draft: AcoDraft, setup: AcoSetup): boolean {
  return acoAlgorithm.setupDifferences(setup, toAcoSetup(draft)).some((name) => name === 'problem' || name === 'map' || name === 'function');
}

/** The labels of the settings that differ from the run's and so need a restart. */
export function resetChanges(draft: AcoDraft, setup: AcoSetup, seed: number): string[] {
  return [...acoAlgorithm.setupDifferences(setup, toAcoSetup(draft)), ...(numberOf(draft.seed) !== seed ? ['seed'] : [])];
}

/** τ0's two defaults for the form as it stands: the usual one, and the one for the MAX–MIN bounds (from its ρ and Q). */
export function tau0Defaults(draft: AcoDraft): { usual: number; bounded: number } | undefined {
  const errors = validateAcoDraft(draft);
  if (errors.mapN || errors.mapSeed || errors.ants || errors.rho || errors.q) return undefined;
  const setup = toAcoSetup(draft);
  const params = toAcoParams(draft);
  return { usual: defaultTau0(setup, { ...params, bounds: false }), bounded: defaultTau0(setup, { ...params, bounds: true }) };
}

/** A number for a field: as short as it can be while still giving the value back to four significant figures. */
export const fieldText = (value: number): string => String(Number(value.toPrecision(4)));

/**
 * Changes a setup field. Another example brings its own settings and seed; another map or function its own ants, τ0
 * and parameters, keeping the rule (as the lists on the screen do). Going back to the running one brings the run's
 * back. More ants on a map move τ0 with them while it is still at its default.
 */
export function choose(
  draft: AcoDraft,
  running: { setup: AcoSetup; params: AcoParams; seed: number },
  change: Partial<Pick<AcoDraft, 'problem' | 'map' | 'function' | 'ants'>>,
): AcoDraft {
  if (change.ants !== undefined) {
    const before = tau0Defaults(draft);
    const next = { ...draft, ants: change.ants };
    const after = tau0Defaults(next);
    // at its default, written in full or to the four figures the default button writes
    const atDefault = before !== undefined && Math.abs(numberOf(draft.tau0) - before.usual) <= 1e-3 * before.usual;
    return atDefault && after ? { ...next, tau0: fieldText(after.usual) } : next;
  }
  const next = { ...draft, ...change };
  const example = change.problem !== undefined && change.problem !== draft.problem;
  // a map half typed is left alone: there is no map to take defaults from yet
  if (next.problem === 'tsp' && (validateAcoDraft(next).mapN || validateAcoDraft(next).mapSeed)) return next;
  if (!rescales(next, running.setup)) return { ...next, ...setupFields(running.setup), ...paramFields(running.params), ...(example ? { seed: String(running.seed) } : {}) };
  const asked = toAcoSetup(next);
  const setup = asked.problem === 'grid' ? acoSetupOf('grid', asked.function) : acoSetupOf('tsp', asked.map);
  const defaults = acoDefaults(setup);
  const rule = example ? defaults.params.rule : draft.rule;
  return { ...next, ...setupFields(setup), ...paramFields({ ...defaults.params, rule }), ...(example ? { seed: String(defaults.seed) } : {}) };
}
