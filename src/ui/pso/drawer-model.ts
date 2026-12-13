import { landscapeFunctionInfo, psoAlgorithm, psoDefaults, psoLimits, type LandscapeFunction, type PsoBoundary, type PsoParams, type PsoSetup, type PsoTopology } from '../../engine';
import { count, sig } from './words';

/** The swarm drawer's form: numbers as the typed text, so a half-typed one is a message and not a crash. */
export interface PsoDraft {
  function: LandscapeFunction;
  particles: string;
  velocities: PsoSetup['velocities'];
  seed: string;
  inertia: string;
  fall: boolean;
  inertiaEnd: string;
  c1: string;
  c2: string;
  topology: PsoTopology;
  boundary: PsoBoundary;
  vmaxOn: boolean;
  /** The speed limit's share of the range, kept while the limit is off. */
  vmax: string;
  iterations: string;
  atOptimum: boolean;
  epsilon: string;
}

export type PsoField = 'particles' | 'seed' | 'inertia' | 'inertiaEnd' | 'c1' | 'c2' | 'vmax' | 'iterations' | 'epsilon';

/** The share a speed limit starts at when it is switched on. */
const usualVmax = 0.2;

/** The fields that change at an iteration boundary. */
export const paramFields = (params: PsoParams) => ({
  inertia: String(params.inertia),
  fall: params.fall,
  inertiaEnd: String(params.inertiaEnd),
  c1: String(params.c1),
  c2: String(params.c2),
  topology: params.topology,
  boundary: params.boundary,
  vmaxOn: params.vmax > 0,
  vmax: String(params.vmax > 0 ? params.vmax : usualVmax),
  iterations: String(params.stop.generationLimit),
  atOptimum: params.stop.atOptimum,
  epsilon: String(params.stop.epsilon),
});

export const psoDraftOf = (setup: PsoSetup, params: PsoParams, seed: number): PsoDraft => ({
  function: setup.function,
  particles: String(setup.particles),
  velocities: setup.velocities,
  seed: String(seed),
  ...paramFields(params),
});

/** The number a field says, or NaN when it says none (an empty field is not zero). */
const numberOf = (text: string): number => (text.trim() === '' ? NaN : Number(text));
const whole = (text: string, lo: number, hi: number) => {
  const value = numberOf(text);
  return Number.isInteger(value) && value >= lo && value <= hi;
};
const within = (text: string, lo: number, hi: number) => numberOf(text) >= lo && numberOf(text) <= hi;

export const toPsoSetup = (draft: PsoDraft): PsoSetup => ({ function: draft.function, particles: numberOf(draft.particles), velocities: draft.velocities });

export const toPsoParams = (draft: PsoDraft): PsoParams => ({
  inertia: numberOf(draft.inertia),
  inertiaEnd: numberOf(draft.inertiaEnd),
  fall: draft.fall,
  c1: numberOf(draft.c1),
  c2: numberOf(draft.c2),
  topology: draft.topology,
  boundary: draft.boundary,
  vmax: draft.vmaxOn ? numberOf(draft.vmax) : 0,
  stop: { generationLimit: numberOf(draft.iterations), atOptimum: draft.atOptimum, epsilon: numberOf(draft.epsilon) },
});

/** The speed limit in the function's own units, or nothing while the share is not a number. */
export function vmaxText(draft: PsoDraft): string {
  const share = numberOf(draft.vmax);
  if (!(share > 0 && share <= 1)) return '';
  const { lo, hi } = landscapeFunctionInfo[draft.function].bounds;
  return `vmax = ${sig(share * (hi - lo))} in each of x and y`;
}

export function validatePsoDraft(draft: PsoDraft): Partial<Record<PsoField, string>> {
  const errors: Partial<Record<PsoField, string>> = {};
  const { minParticles, maxParticles, inertia, c, iterations } = psoLimits;
  if (!whole(draft.particles, minParticles, maxParticles)) errors.particles = `The number of particles must be a whole number from ${minParticles} to ${maxParticles}.`;
  if (!whole(draft.seed, 0, 4294967295)) errors.seed = 'The seed must be a whole number from 0 to 4294967295.';
  if (!within(draft.inertia, 0, inertia)) errors.inertia = `w must be a number from 0 to ${inertia}.`;
  // a field that is switched off is kept as typed, and not checked
  if (draft.fall && !within(draft.inertiaEnd, 0, inertia)) errors.inertiaEnd = `w at the end must be a number from 0 to ${inertia}.`;
  if (!within(draft.c1, 0, c)) errors.c1 = `c₁ must be a number from 0 to ${c}.`;
  if (!within(draft.c2, 0, c)) errors.c2 = `c₂ must be a number from 0 to ${c}.`;
  if (draft.vmaxOn && !(numberOf(draft.vmax) > 0 && numberOf(draft.vmax) <= 1)) errors.vmax = 'The speed limit must be a share of the range above 0 and at most 1.';
  if (!whole(draft.iterations, 1, iterations)) errors.iterations = `The number of iterations must be a whole number from 1 to ${count(iterations)}.`;
  if (draft.atOptimum && !(numberOf(draft.epsilon) > 0 && Number.isFinite(numberOf(draft.epsilon)))) errors.epsilon = 'ε must be a number greater than 0.';
  return errors;
}

const setupErrors: readonly PsoField[] = ['particles', 'seed'];
/** Whether a field's error is in the setup (which waits for a restart) rather than in the parameters. */
export const isSetupField = (field: string): boolean => setupErrors.includes(field as PsoField);

/** Whether the form is on another function, whose ε is its own: the parameters then wait for its restart. */
export const rescales = (draft: PsoDraft, setup: PsoSetup): boolean => draft.function !== setup.function;

/** The names of the settings that differ from the run's and so need a restart. */
export function resetChanges(draft: PsoDraft, setup: PsoSetup, seed: number): string[] {
  const asked = toPsoSetup(draft);
  return [...psoAlgorithm.setupDifferences(setup, asked), ...(numberOf(draft.seed) !== seed ? ['seed'] : [])];
}

/** Another function brings its own ε; going back to the running one brings the run's back. */
export function chooseFunction(draft: PsoDraft, running: { setup: PsoSetup; params: PsoParams }, fn: LandscapeFunction): PsoDraft {
  const epsilon = fn === running.setup.function ? running.params.stop.epsilon : psoDefaults({ ...running.setup, function: fn }).params.stop.epsilon;
  return { ...draft, function: fn, epsilon: String(epsilon) };
}
