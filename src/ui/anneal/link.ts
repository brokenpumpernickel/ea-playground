import {
  annealLimits,
  annealRules,
  coolingCurves,
  landscapeFunctions,
  saurusBounds,
  shapeIds,
  validateAnnealParams,
  validateTsp,
  type AnnealParams,
  type AnnealSetup,
  type XY,
} from '../../engine';
import { exactKeys, isNumber, isObject, seedProblem, versionProblem, type Json } from '../link-checks';
import { annealMenuEntry } from '../menu';
import type { AnnealSessionConfig } from '../session-start';

/**
 * An annealing run's whole configuration, as a share link carries it. It is the run's own, except that a drawing is
 * written as one short string (see `encodeDrawing`), and is left out when the points do not aim for it.
 */
export interface AnnealLinkConfig {
  readonly v: 1;
  readonly problem: typeof annealMenuEntry.id;
  readonly setup: unknown;
  readonly params: AnnealParams;
  readonly seed: number;
}

export const annealConfigOf = (setup: AnnealSetup, params: AnnealParams, seed: number): AnnealLinkConfig => ({
  v: 1,
  problem: annealMenuEntry.id,
  setup: setup.problem === 'datasaurus' ? { ...setup, drawing: setup.target === 'drawing' ? encodeDrawing(setup.drawing) : '' } : setup,
  params,
  seed,
});

/* ----------------------------------------------------------------------- drawings */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * Strokes of whole-unit points as text: each x and y as its difference from the point before, zigzagged to a
 * non-negative number and written five bits to a character (the sixth bit says that more follows). A dragged line
 * moves a few units at a time, so most points take two characters. Strokes are parted by a full stop.
 */
export function encodeDrawing(strokes: readonly (readonly XY[])[]): string {
  const last = [0, 0];
  const number = (value: number, axis: 0 | 1) => {
    const step = value - last[axis]!;
    last[axis] = value;
    let rest = step >= 0 ? 2 * step : -2 * step - 1;
    let text = '';
    do {
      const five = rest % 32;
      rest = Math.floor(rest / 32);
      text += ALPHABET[five + (rest > 0 ? 32 : 0)];
    } while (rest > 0);
    return text;
  };
  return strokes.map((stroke) => stroke.map(([x, y]) => number(x, 0) + number(y, 1)).join('')).join('.');
}

/** The strokes a text says, or undefined when it says none: damaged, or a point outside the picture. */
export function decodeDrawing(text: string): XY[][] | undefined {
  if (text === '') return [];
  const last = [0, 0];
  const strokes: XY[][] = [];
  for (const part of text.split('.')) {
    const numbers: number[] = [];
    let value = 0;
    let scale = 1;
    for (const character of part) {
      const digit = ALPHABET.indexOf(character);
      if (digit < 0 || scale > 32 * 32) return undefined;
      value += (digit % 32) * scale;
      if (digit >= 32) scale *= 32;
      else {
        const axis = numbers.length % 2;
        last[axis]! += value % 2 === 0 ? value / 2 : -(value + 1) / 2;
        if (last[axis]! < saurusBounds.lo || last[axis]! > saurusBounds.hi) return undefined;
        numbers.push(last[axis]!);
        value = 0;
        scale = 1;
      }
    }
    if (scale !== 1 || numbers.length === 0 || numbers.length % 2 !== 0) return undefined;
    strokes.push(Array.from({ length: numbers.length / 2 }, (_, k): XY => [numbers[2 * k]!, numbers[2 * k + 1]!]));
  }
  return strokes;
}

/* ----------------------------------------------------------------------- decoding */

export type DecodedAnneal = { readonly ok: true; readonly config: AnnealSessionConfig } | { readonly ok: false; readonly problems: readonly string[] };

const oneOf = (value: unknown, allowed: readonly string[]) => typeof value === 'string' && allowed.includes(value);

function readSetup(json: unknown, problems: string[]): AnnealSetup | undefined {
  if (!isObject(json)) {
    problems.push('"setup" must be an object.');
    return undefined;
  }
  const before = problems.length;
  const done = (setup: unknown) => (problems.length === before ? (setup as AnnealSetup) : undefined);
  if (json.problem === 'landscape') {
    exactKeys(json, 'setup', ['problem', 'function'], [], problems);
    if ('function' in json && !oneOf(json.function, landscapeFunctions)) problems.push(`There is no landscape function called "${String(json.function)}".`);
    return done(json);
  }
  if (json.problem === 'tsp') {
    exactKeys(json, 'setup', ['problem', 'map'], [], problems);
    if ('map' in json && exactKeys(json.map, 'setup.map', ['instance', 'n', 'seed'], [], problems)) {
      const map = json.map as Json;
      if (typeof map.instance !== 'string' || !isNumber(map.n) || !isNumber(map.seed)) problems.push('"setup.map" needs the name of a map, a number of cities and a seed.');
      else problems.push(...validateTsp(map as never));
    }
    return done(json);
  }
  if (json.problem !== 'datasaurus') {
    problems.push('The example must be one of datasaurus, landscape and tsp.');
    return undefined;
  }
  exactKeys(json, 'setup', ['problem', 'target', 'start', 'fit', 'drawing'], [], problems);
  if ('target' in json && !oneOf(json.target, [...shapeIds, 'drawing'])) problems.push(`There is no target shape called "${String(json.target)}".`);
  if ('start' in json && !oneOf(json.start, ['dino', 'cloud'])) problems.push('The start must be "dino" or "cloud".');
  if ('fit' in json && typeof json.fit !== 'boolean') problems.push('"fit" must be true or false.');
  let drawing: XY[][] = [];
  if ('drawing' in json) {
    const read = typeof json.drawing === 'string' ? decodeDrawing(json.drawing) : undefined;
    if (!read) problems.push('The drawing cannot be read.');
    else if (read.reduce((sum, stroke) => sum + stroke.length, 0) > annealLimits.drawingPoints) problems.push(`The drawing has more than ${annealLimits.drawingPoints} points.`);
    else if (json.target === 'drawing' && read.length === 0) problems.push('The target is a drawing, but there is none.');
    else drawing = read;
  }
  return done({ ...json, drawing });
}

function readParams(json: unknown, problems: string[]): AnnealParams | undefined {
  const before = problems.length;
  if (!exactKeys(json, 'params', ['rule', 'cooling', 'movesPerBlock', 'step', 'tourMove', 'stop'], [], problems)) return undefined;
  const number = (value: unknown, path: string) => {
    if (value !== undefined && !isNumber(value)) problems.push(`"${path}" must be a number.`);
  };
  if ('rule' in json && !oneOf(json.rule, annealRules)) problems.push(`There is no rule called "${String(json.rule)}".`);
  if ('cooling' in json && exactKeys(json.cooling, 'params.cooling', ['metropolis', 'fixed'], [], problems)) {
    for (const rule of ['metropolis', 'fixed'] as const) {
      const cooling = (json.cooling as Json)[rule];
      if (cooling === undefined || !exactKeys(cooling, `params.cooling.${rule}`, ['curve', 'start', 'end'], [], problems)) continue;
      if ('curve' in cooling && !oneOf(cooling.curve, coolingCurves)) problems.push(`There is no cooling curve called "${String(cooling.curve)}".`);
      number(cooling.start, `params.cooling.${rule}.start`);
      number(cooling.end, `params.cooling.${rule}.end`);
    }
  }
  number(json.movesPerBlock, 'params.movesPerBlock');
  number(json.step, 'params.step');
  if ('tourMove' in json && !oneOf(json.tourMove, ['swap', 'inversion', 'insertion'])) problems.push(`There is no tour move called "${String(json.tourMove)}".`);
  if ('stop' in json && exactKeys(json.stop, 'params.stop', ['generationLimit'], [], problems)) number((json.stop as Json).generationLimit, 'params.stop.generationLimit');
  if (problems.length > before) return undefined;
  problems.push(...validateAnnealParams(json as unknown as AnnealParams));
  return problems.length > before ? undefined : (json as unknown as AnnealParams);
}

/** Reads what a link said, once it is known to be about annealing: strict, with every problem named together. */
export function decodeAnneal(json: Json): DecodedAnneal {
  const problems: string[] = [];
  exactKeys(json, 'configuration', ['v', 'problem', 'setup', 'params', 'seed'], [], problems);
  versionProblem(json, problems);
  seedProblem(json, problems);
  const setup = 'setup' in json ? readSetup(json.setup, problems) : undefined;
  const params = 'params' in json ? readParams(json.params, problems) : undefined;
  if (problems.length > 0 || !setup || !params) return { ok: false, problems };
  return { ok: true, config: { setup, params, seed: json.seed as number } };
}
