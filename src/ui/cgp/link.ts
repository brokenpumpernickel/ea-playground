import { validateCgpParams, validateCgpSetup, type CgpParams, type CgpSetup } from '../../engine';
import { exactKeys, seedProblem, versionProblem, type Json } from '../link-checks';
import { cgpMenuEntry } from '../menu';

/** A Cartesian program's whole configuration, as a share link carries it (the GA's is `RunConfig`). */
export interface CgpRunConfig {
  readonly v: 1;
  readonly problem: typeof cgpMenuEntry.id;
  readonly setup: CgpSetup;
  readonly params: CgpParams;
  readonly seed: number;
}

export const cgpConfigOf = (setup: CgpSetup, params: CgpParams, seed: number): CgpRunConfig => ({ v: 1, problem: cgpMenuEntry.id, setup, params, seed });

export type DecodedCgp = { readonly ok: true; readonly config: CgpRunConfig } | { readonly ok: false; readonly problems: readonly string[] };

/** Reads what a link said, once it is known to be about Cartesian GP: strict, with every problem named together. */
export function decodeCgp(json: Json): DecodedCgp {
  const problems: string[] = [];
  if (!exactKeys(json, 'configuration', ['v', 'problem', 'setup', 'params', 'seed'], [], problems)) return { ok: false, problems };
  versionProblem(json, problems);
  seedProblem(json, problems);
  if ('setup' in json) problems.push(...validateCgpSetup(json.setup));
  if ('params' in json) problems.push(...validateCgpParams(json.params));
  return problems.length > 0 ? { ok: false, problems } : { ok: true, config: json as unknown as CgpRunConfig };
}
