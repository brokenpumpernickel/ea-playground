import { decodeAco, type AcoLinkConfig } from './aco/link';
import { decodePso, type PsoLinkConfig } from './pso/link';
import { decodeAnneal, type AnnealLinkConfig } from './anneal/link';
import { decodeCgp, type CgpRunConfig } from './cgp/link';
import { isObject } from './link-checks';
import { acoMenuEntry, annealMenuEntry, cgpMenuEntry, psoMenuEntry } from './menu';
import { decodeConfig, encodeConfig, readLink, type RunConfig } from './run-config';
import type { AcoSessionConfig, AnnealSessionConfig, PsoSessionConfig } from './session-start';

/** Links longer than this are warned about: some chat and mail tools cut or break long URLs. */
export const longLinkLimit = 2000;

/** The page's own address without any hash, which is where a link's `#v1.…` goes. */
export const addressWithoutHash = (href: string): string => href.split('#')[0]!;

export const linkFor = (href: string, config: RunConfig | CgpRunConfig | AnnealLinkConfig | AcoLinkConfig | PsoLinkConfig): string => addressWithoutHash(href) + encodeConfig(config);

/** What the address the app was opened with asks for. */
export type Startup =
  | { readonly kind: 'none' }
  | { readonly kind: 'config'; readonly config: RunConfig }
  | { readonly kind: 'cgp'; readonly config: CgpRunConfig }
  | { readonly kind: 'anneal'; readonly config: AnnealSessionConfig }
  | { readonly kind: 'aco'; readonly config: AcoSessionConfig }
  | { readonly kind: 'pso'; readonly config: PsoSessionConfig }
  | { readonly kind: 'invalid'; readonly problems: readonly string[] };

/**
 * A hash starting `#v` and a digit is an attempt at a share link, so a damaged one is reported rather than ignored.
 * Any other hash (an in-page anchor, nothing at all) is not ours and is left alone.
 */
export function startupOf(hash: string): Startup {
  if (!/^#v\d/.test(hash)) return { kind: 'none' };
  const read = readLink(hash);
  if (!read.ok) return { kind: 'invalid', problems: read.problems };
  if (isObject(read.json) && read.json.problem === cgpMenuEntry.id) {
    const result = decodeCgp(read.json);
    return result.ok ? { kind: 'cgp', config: result.config } : { kind: 'invalid', problems: result.problems };
  }
  if (isObject(read.json) && read.json.problem === annealMenuEntry.id) {
    const result = decodeAnneal(read.json);
    return result.ok ? { kind: 'anneal', config: result.config } : { kind: 'invalid', problems: result.problems };
  }
  if (isObject(read.json) && read.json.problem === psoMenuEntry.id) {
    const result = decodePso(read.json);
    return result.ok ? { kind: 'pso', config: result.config } : { kind: 'invalid', problems: result.problems };
  }
  if (isObject(read.json) && read.json.problem === acoMenuEntry.id) {
    const result = decodeAco(read.json);
    return result.ok ? { kind: 'aco', config: result.config } : { kind: 'invalid', problems: result.problems };
  }
  const result = decodeConfig(hash);
  return result.ok ? { kind: 'config', config: result.config } : { kind: 'invalid', problems: result.problems };
}
