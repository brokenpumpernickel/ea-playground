import { acoMenuEntry, annealMenuEntry, cgpMenuEntry, psoMenuEntry } from './menu';
import { defaultsOf, entryOf } from './problems';
import type { SessionStart } from './session-start';

/** The session a menu entry opens, on its own defaults; undefined for an id the menu does not have. */
export function startFor(id: string): SessionStart | undefined {
  if (id === cgpMenuEntry.id) return { algorithm: 'cgp' };
  if (id === annealMenuEntry.id) return { algorithm: 'anneal' };
  if (id === acoMenuEntry.id) return { algorithm: 'aco' };
  if (id === psoMenuEntry.id) return { algorithm: 'pso' };
  const entry = entryOf(id);
  if (!entry) return undefined;
  const options = entry.defaultOptions();
  const defaults = defaultsOf(entry, options);
  return { algorithm: 'ga', config: { setup: { problem: entry.create(options), init: defaults.init }, params: defaults.params, seed: defaults.seed, problem: id, options } };
}
