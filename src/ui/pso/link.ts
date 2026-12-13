import { psoBoundaries, psoTopologies, validatePsoParams, validatePsoSetup, type PsoParams, type PsoSetup } from '../../engine';
import { exactKeys, isNumber, seedProblem, versionProblem, type Json } from '../link-checks';
import { psoMenuEntry } from '../menu';
import type { PsoSessionConfig } from '../session-start';

/** A swarm run's whole configuration, as a share link carries it: the run's own setup, parameters and seed. */
export interface PsoLinkConfig {
  readonly v: 1;
  readonly problem: typeof psoMenuEntry.id;
  readonly setup: PsoSetup;
  readonly params: PsoParams;
  readonly seed: number;
}

export const psoConfigOf = (setup: PsoSetup, params: PsoParams, seed: number): PsoLinkConfig => ({ v: 1, problem: psoMenuEntry.id, setup, params, seed });

export type DecodedPso = { readonly ok: true; readonly config: PsoSessionConfig } | { readonly ok: false; readonly problems: readonly string[] };

const oneOf = (value: unknown, allowed: readonly string[]) => typeof value === 'string' && allowed.includes(value);
const number = (value: unknown, path: string, problems: string[]) => {
  if (value !== undefined && !isNumber(value)) problems.push(`"${path}" must be a number.`);
};
const flag = (value: unknown, path: string, problems: string[]) => {
  if (value !== undefined && typeof value !== 'boolean') problems.push(`"${path}" must be true or false.`);
};

function readSetup(json: unknown, problems: string[]): PsoSetup | undefined {
  const before = problems.length;
  if (!exactKeys(json, 'setup', ['function', 'particles', 'velocities'], [], problems)) return undefined;
  number(json.particles, 'setup.particles', problems);
  if (problems.length > before) return undefined;
  problems.push(...validatePsoSetup(json as unknown as PsoSetup));
  return problems.length > before ? undefined : (json as unknown as PsoSetup);
}

function readParams(json: unknown, problems: string[]): PsoParams | undefined {
  const before = problems.length;
  if (!exactKeys(json, 'params', ['inertia', 'inertiaEnd', 'fall', 'c1', 'c2', 'topology', 'boundary', 'vmax', 'stop'], [], problems)) return undefined;
  for (const key of ['inertia', 'inertiaEnd', 'c1', 'c2', 'vmax'] as const) number(json[key], `params.${key}`, problems);
  flag(json.fall, 'params.fall', problems);
  if ('topology' in json && !oneOf(json.topology, psoTopologies)) problems.push(`There is no topology called "${String(json.topology)}".`);
  if ('boundary' in json && !oneOf(json.boundary, psoBoundaries)) problems.push(`There is no boundary rule called "${String(json.boundary)}".`);
  if ('stop' in json && exactKeys(json.stop, 'params.stop', ['generationLimit', 'atOptimum', 'epsilon'], [], problems)) {
    const stop = json.stop as Json;
    number(stop.generationLimit, 'params.stop.generationLimit', problems);
    number(stop.epsilon, 'params.stop.epsilon', problems);
    flag(stop.atOptimum, 'params.stop.atOptimum', problems);
  }
  if (problems.length > before) return undefined;
  problems.push(...validatePsoParams(json as unknown as PsoParams));
  return problems.length > before ? undefined : (json as unknown as PsoParams);
}

/** Reads what a link said, once it is known to be about particle swarm optimisation: strict, with every problem named together. */
export function decodePso(json: Json): DecodedPso {
  const problems: string[] = [];
  exactKeys(json, 'configuration', ['v', 'problem', 'setup', 'params', 'seed'], [], problems);
  versionProblem(json, problems);
  seedProblem(json, problems);
  const setup = 'setup' in json ? readSetup(json.setup, problems) : undefined;
  const params = 'params' in json ? readParams(json.params, problems) : undefined;
  if (problems.length > 0 || !setup || !params) return { ok: false, problems };
  return { ok: true, config: { setup, params, seed: json.seed as number } };
}
