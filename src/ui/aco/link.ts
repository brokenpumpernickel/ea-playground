import { acoFunctions, acoRules, validateAcoParams, validateAcoSetup, type AcoParams, type AcoSetup } from '../../engine';
import { exactKeys, isNumber, seedProblem, versionProblem, type Json } from '../link-checks';
import { acoMenuEntry } from '../menu';
import type { AcoSessionConfig } from '../session-start';

/** An ant colony run's whole configuration, as a share link carries it: the run's own setup, parameters and seed. */
export interface AcoLinkConfig {
  readonly v: 1;
  readonly problem: typeof acoMenuEntry.id;
  readonly setup: AcoSetup;
  readonly params: AcoParams;
  readonly seed: number;
}

export const acoConfigOf = (setup: AcoSetup, params: AcoParams, seed: number): AcoLinkConfig => ({ v: 1, problem: acoMenuEntry.id, setup, params, seed });

export type DecodedAco = { readonly ok: true; readonly config: AcoSessionConfig } | { readonly ok: false; readonly problems: readonly string[] };

const oneOf = (value: unknown, allowed: readonly string[]) => typeof value === 'string' && allowed.includes(value);
const number = (value: unknown, path: string, problems: string[]) => {
  if (value !== undefined && !isNumber(value)) problems.push(`"${path}" must be a number.`);
};

function readSetup(json: unknown, problems: string[]): AcoSetup | undefined {
  const before = problems.length;
  if (!exactKeys(json, 'setup', [], ['problem', 'map', 'function', 'values', 'ants', 'tau0'], problems)) return undefined;
  if (json.problem === 'tsp') {
    exactKeys(json, 'setup', ['problem', 'map', 'ants', 'tau0'], [], problems);
    if ('map' in json && exactKeys(json.map, 'setup.map', ['instance', 'n', 'seed'], [], problems)) {
      const map = json.map as Json;
      if (typeof map.instance !== 'string' || !isNumber(map.n) || !isNumber(map.seed)) problems.push('"setup.map" needs the name of a map, a number of cities and a seed.');
    }
  } else if (json.problem === 'grid') {
    exactKeys(json, 'setup', ['problem', 'function', 'values', 'ants', 'tau0'], [], problems);
    if ('function' in json && !oneOf(json.function, acoFunctions)) problems.push(`There is no function called "${String(json.function)}".`);
    number(json.values, 'setup.values', problems);
  } else {
    problems.push('The example must be tsp or grid.');
    return undefined;
  }
  number(json.ants, 'setup.ants', problems);
  number(json.tau0, 'setup.tau0', problems);
  if (problems.length > before) return undefined;
  problems.push(...validateAcoSetup(json as unknown as AcoSetup));
  return problems.length > before ? undefined : (json as unknown as AcoSetup);
}

function readParams(json: unknown, problems: string[]): AcoParams | undefined {
  const before = problems.length;
  if (!exactKeys(json, 'params', ['alpha', 'beta', 'rho', 'q', 'rule', 'elite', 'ranked', 'bounds', 'stop'], [], problems)) return undefined;
  for (const key of ['alpha', 'beta', 'rho', 'q', 'elite', 'ranked'] as const) number(json[key], `params.${key}`, problems);
  if ('rule' in json && !oneOf(json.rule, acoRules)) problems.push(`There is no update rule called "${String(json.rule)}".`);
  if ('bounds' in json && typeof json.bounds !== 'boolean') problems.push('"params.bounds" must be true or false.');
  if ('stop' in json && exactKeys(json.stop, 'params.stop', ['generationLimit', 'atOptimum'], [], problems)) {
    const stop = json.stop as Json;
    number(stop.generationLimit, 'params.stop.generationLimit', problems);
    if ('atOptimum' in stop && typeof stop.atOptimum !== 'boolean') problems.push('"params.stop.atOptimum" must be true or false.');
  }
  if (problems.length > before) return undefined;
  problems.push(...validateAcoParams(json as unknown as AcoParams));
  return problems.length > before ? undefined : (json as unknown as AcoParams);
}

/** Reads what a link said, once it is known to be about ant colony optimisation: strict, with every problem named together. */
export function decodeAco(json: Json): DecodedAco {
  const problems: string[] = [];
  exactKeys(json, 'configuration', ['v', 'problem', 'setup', 'params', 'seed'], [], problems);
  versionProblem(json, problems);
  seedProblem(json, problems);
  const setup = 'setup' in json ? readSetup(json.setup, problems) : undefined;
  const params = 'params' in json ? readParams(json.params, problems) : undefined;
  if (problems.length > 0 || !setup || !params) return { ok: false, problems };
  return { ok: true, config: { setup, params, seed: json.seed as number } };
}
