import { expect } from 'vitest';
import { landscapeFunctionInfo, psoAlgorithm, psoDefaults, psoSetupOf, type LandscapeFunction, type PsoParams, type PsoSetup, type PsoState, type PsoVec } from '../../engine';
import { createRun } from '../../run';

/** Every number a preset's text gives is measured with the real engine by the preset tests. */
type Config = { readonly setup: PsoSetup; readonly params: PsoParams; readonly seed: number };

/** The usual configuration on a function, with some parameters changed. */
export const usual = (fn: LandscapeFunction, change: Partial<PsoParams> = {}, seed = 1): Config => {
  const setup = psoSetupOf(fn);
  return { setup, params: { ...psoDefaults(setup).params, ...change }, seed };
};

/** Plays the whole run, with the configuration's own seed unless another is given: the state at the end of each iteration. */
export const play = (p: Config, seed = p.seed): PsoState[] => {
  const run = createRun(psoAlgorithm, { setup: p.setup, params: p.params, seed }, { eventCacheSize: 1 });
  const last = p.params.stop.generationLimit;
  for (let k = 0; k < last; k++) run.forwardCycle();
  return Array.from({ length: last + 1 }, (_, k) => run.snapshot(k).state as PsoState);
};

/** How each seed from 1 to `seeds` runs. */
export const plays = (p: Config, seeds = 20) => Array.from({ length: seeds }, (_, k) => play(p, k + 1));

/** f at a fitness: the function's own value, whichever way it is optimised. */
export const fOf = (fn: LandscapeFunction, fitness: number) => (landscapeFunctionInfo[fn].goal === 'minimise' ? -fitness : fitness);

/** On two peaks, the narrow hill at (3, 3) is the only place where f passes 0.9. */
export const onNarrowHill = (state: PsoState) => state.best.fitness > 0.9;
export const narrowFoundAt = (states: readonly PsoState[]) => states.findIndex(onNarrowHill);

/** Which of the function's optima a point is within 0.1 of, or −1. */
export const optimumNear = (fn: LandscapeFunction, [x, y]: PsoVec) => landscapeFunctionInfo[fn].optima.findIndex((o) => Math.hypot(x - o.x, y - o.y) < 0.1);
/** How many of the optima some personal best lies on. */
export const minimaHeld = (fn: LandscapeFunction, state: PsoState) => new Set(state.p.map((p) => optimumNear(fn, p)).filter((k) => k >= 0)).size;
/** How many particles' personal bests lie on an optimum. */
export const particlesOnMinimum = (fn: LandscapeFunction, state: PsoState) => state.p.filter((p) => optimumNear(fn, p) >= 0).length;

export const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1]! + sorted[sorted.length >> 1]!) / 2;
};

export const mentions = (text: string, parts: readonly string[]) => {
  for (const part of parts) expect(text, part).toContain(part);
};

/** A number as the texts write it: three significant figures, with a minus sign. */
export const sig3 = (v: number) => String(Number(v.toPrecision(3)) + 0).replace('-', '−');
