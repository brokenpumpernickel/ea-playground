/** How simulated annealing decides on a move, and how its temperature falls. */
export const annealRules = ['metropolis', 'fixed', 'greedy'] as const;
/** `metropolis` is the textbook rule, `fixed` the one of the Datasaurus paper, `greedy` takes only better moves. */
export type AnnealRule = (typeof annealRules)[number];

export const coolingCurves = ['geometric', 'linear', 'smooth', 'constant'] as const;
export type CoolingCurve = (typeof coolingCurves)[number];

export interface Cooling {
  readonly curve: CoolingCurve;
  readonly start: number;
  readonly end: number;
}

/**
 * The chance of taking a move that makes the solution worse by `delta` (negative: better).
 * Metropolis: 1 if not worse, else exp(−delta/T). Fixed chance (Matejka and Fitzmaurice 2017): 1 if strictly better,
 * else T, however much worse. Only better: 1 if strictly better, else 0.
 */
export function acceptanceChance(rule: AnnealRule, delta: number, temperature: number): number {
  if (rule === 'metropolis') return delta <= 0 ? 1 : temperature > 0 ? Math.exp(-delta / temperature) : 0;
  if (delta < 0) return 1;
  return rule === 'fixed' ? temperature : 0;
}

/** The temperature of block `block` (from 1) of a run planned for `blocks`; after those it stays at the end value. */
export function temperatureAt(cooling: Cooling, block: number, blocks: number): number {
  const { curve, start, end } = cooling;
  const u = blocks > 1 ? Math.min(1, Math.max(0, (block - 1) / (blocks - 1))) : 0;
  if (curve === 'constant' || u === 0) return start;
  if (curve === 'linear') return start + (end - start) * u;
  if (curve === 'geometric') return start * (end / start) ** u;
  const eased = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
  return start + (end - start) * eased;
}
