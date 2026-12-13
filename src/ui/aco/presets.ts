import type { AcoParams, AcoSetup } from '../../engine';
import { acoMenuEntry } from '../menu';
import { decodeAco } from './link';

/**
 * An ant colony preset is a plain data file in `presets/`: a whole configuration, the seed that shows its lesson and
 * the words about it. Files are listed in the order of their names.
 */
export interface AcoPreset {
  /** The file's name without the extension. */
  readonly id: string;
  readonly name: string;
  /** One sentence: what the preset is for. */
  readonly lesson: string;
  /** What to look for, including plainly when the run is expected to stall or fail. */
  readonly lookFor: string;
  readonly seed: number;
  readonly setup: AcoSetup;
  readonly params: AcoParams;
}

/** Reads one preset file's contents, naming what is wrong with it. */
export function presetFromData(id: string, data: unknown): AcoPreset {
  const fail = (problem: string): never => {
    throw new Error(`Preset "${id}": ${problem}`);
  };
  if (typeof data !== 'object' || data === null) return fail('the file must hold one JSON object.');
  const { name, lesson, lookFor, ...config } = data as Record<string, unknown>;
  if (config.problem !== acoMenuEntry.id) fail(`"problem" must be "${acoMenuEntry.id}".`);
  for (const [key, text] of Object.entries({ name, lesson, lookFor })) {
    if (typeof text !== 'string' || text.trim() === '') fail(`"${key}" must be a non-empty text.`);
  }
  // the configuration is checked as strictly as a share link's
  const decoded = decodeAco(config);
  if (!decoded.ok) return fail(decoded.problems.join(' '));
  const { setup, params, seed } = decoded.config;
  return { id, name: name as string, lesson: lesson as string, lookFor: lookFor as string, seed, setup, params };
}

const files = import.meta.glob('./presets/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export const presets: readonly AcoPreset[] = Object.keys(files)
  .sort()
  .map((path) => presetFromData(path.replace(/^.*\/(.*)\.json$/, '$1'), files[path]));
