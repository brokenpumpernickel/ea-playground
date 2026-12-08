import { describe, expect, test } from 'vitest';
import { annealAlgorithm, annealDefaults, annealLimits, type AnnealSetup, type XY } from '../../engine';
import { createRun } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { encodeConfig } from '../run-config';
import { longLinkLimit, startupOf } from '../share-link';
import { annealConfigOf, decodeDrawing, encodeDrawing } from './link';
import { createAnnealSession } from './session.svelte';

const dino: AnnealSetup = { problem: 'datasaurus', target: 'star', start: 'cloud', fit: true, drawing: [] };
const drawn: AnnealSetup = { problem: 'datasaurus', target: 'drawing', start: 'dino', fit: false, drawing: [[[-9, 109], [109, -9], [50, 52]], [[50, 50]]] };
const setups: AnnealSetup[] = [
  dino,
  drawn,
  { problem: 'landscape', function: 'himmelblau' },
  { problem: 'tsp', map: { instance: 'random', n: 12, seed: 9 } },
];

const open = (setup: AnnealSetup, change: Partial<ReturnType<typeof annealDefaults>['params']> = {}, seed = 12) => {
  const params = { ...annealDefaults(setup).params, ...change };
  return startupOf(encodeConfig(annealConfigOf(setup, params, seed)));
};
const problems = (json: unknown) => {
  const made = startupOf(`#v1.${btoa(JSON.stringify(json)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`);
  return made.kind === 'invalid' ? made.problems : [`accepted as ${made.kind}`];
};
const good = () => annealConfigOf(dino, annealDefaults(dino).params, 1) as ReturnType<typeof annealConfigOf> & { setup: object };

describe('a link to an annealing run', () => {
  test.each(setups)('opens the same run: $problem $target $function', (setup) => {
    const params = { ...annealDefaults(setup).params, rule: 'metropolis', movesPerBlock: 30, tourMove: 'swap' } as const;
    const made = startupOf(encodeConfig(annealConfigOf(setup, params, 12)));
    expect(made).toEqual({ kind: 'anneal', config: { setup, params, seed: 12 } });
    if (made.kind !== 'anneal') return;
    const end = (config: { setup: AnnealSetup; params: typeof params; seed: number }) => {
      const run = createRun(annealAlgorithm, config);
      run.forwardCycle();
      return run.snapshot(1).state;
    };
    expect(end(made.config as never)).toEqual(end({ setup, params, seed: 12 }));
  });

  test('carries a drawing only when the points aim for it', () => {
    const kept: AnnealSetup = { ...dino, drawing: [[[1, 2], [30, 40]]] };
    expect(open(kept)).toMatchObject({ kind: 'anneal', config: { setup: dino } });
  });

  test('is what the session shares, waiting changes included', () => {
    const session = createAnnealSession({ scheduler: createFakeScheduler(), config: { setup: drawn as never, params: annealDefaults(drawn).params, seed: 5 } });
    session.stepMicro();
    session.setRule('greedy');
    expect(session.shareConfig).toMatchObject({ v: 1, problem: 'anneal', seed: 5, params: { rule: 'greedy' } });
    const made = startupOf(encodeConfig(session.shareConfig));
    expect(made).toMatchObject({ kind: 'anneal', config: { setup: drawn, seed: 5 } });
  });

  test('stays short enough to send, with the longest drawing', () => {
    // dragged lines: a point every few units, wandering over the whole picture
    const long: XY[] = Array.from({ length: annealLimits.drawingPoints }, (_, k): XY => [Math.round(50 + 55 * Math.sin(k / 17)) + 0, Math.round(50 + 55 * Math.cos(k / 23)) + 0]);
    const link = encodeConfig(annealConfigOf({ ...drawn, drawing: [long] }, annealDefaults(drawn).params, 4294967295));
    expect(link.length).toBeLessThan(longLinkLimit - 100);
    expect(startupOf(link)).toMatchObject({ kind: 'anneal', config: { setup: { drawing: [long] } } });
  });

  test('writes a drawing compactly and reads it back', () => {
    const strokes: XY[][] = [[[-9, -9], [109, 109], [-9, 109]], [[0, 0]], [[16, -9], [31, 6]]];
    expect(decodeDrawing(encodeDrawing(strokes))).toEqual(strokes);
    expect(encodeDrawing([])).toBe('');
    expect(decodeDrawing('')).toEqual([]);
    // a step of a few units is one character for each of x and y
    expect(encodeDrawing([[[0, 0], [3, -2], [5, 1]]])).toBe('AAGDEG');
    expect(decodeDrawing('A')).toBeUndefined(); // half a point
    expect(decodeDrawing('g')).toBeUndefined(); // half a number
    expect(decodeDrawing('A!')).toBeUndefined();
    expect(decodeDrawing('AA..AA')).toBeUndefined(); // a stroke with nothing in it
    expect(decodeDrawing(encodeDrawing([[[110, 0]]]))).toBeUndefined(); // outside the picture
    expect(decodeDrawing(encodeDrawing([[[0, -10]]]))).toBeUndefined();
  });

  test('says what is wrong with a damaged one', () => {
    const config = good();
    expect(problems({ ...config, extra: 1 })).toEqual(['"configuration" has an unknown key "extra".']);
    expect(problems({ ...config, seed: -1 })).toEqual(['The seed must be a whole number from 0 to 4294967295.']);
    expect(problems({ ...config, setup: { ...config.setup, problem: 'knapsack' } })).toEqual(['The example must be one of datasaurus, landscape and tsp.']);
    expect(problems({ ...config, setup: { ...config.setup, target: 'dog', start: 'cat', fit: 'yes' } })).toEqual([
      'There is no target shape called "dog".',
      'The start must be "dino" or "cloud".',
      '"fit" must be true or false.',
    ]);
    expect(problems({ ...config, setup: { ...config.setup, target: 'drawing' } })).toEqual(['The target is a drawing, but there is none.']);
    expect(problems({ ...config, setup: { ...config.setup, target: 'drawing', drawing: '??' } })).toEqual(['The drawing cannot be read.']);
    const long = encodeDrawing([Array.from({ length: annealLimits.drawingPoints + 1 }, (_, k): XY => [k % 2, 0])]);
    expect(problems({ ...config, setup: { ...config.setup, target: 'drawing', drawing: long } })).toEqual([`The drawing has more than ${annealLimits.drawingPoints} points.`]);
    expect(problems({ ...config, setup: { problem: 'landscape', function: 'flat' } })).toEqual(['There is no landscape function called "flat".']);
    expect(problems({ ...config, setup: { problem: 'tsp', map: { instance: 'circle', n: 99, seed: 1 } } })[0]).toMatch(/number of cities/);
    expect(problems({ ...config, setup: { problem: 'tsp', map: 'berlin52' } })).toEqual(['"setup.map" must be an object.']);
  });

  test('refuses parameters the drawer would refuse', () => {
    const config = good();
    const params = config.params;
    expect(problems({ ...config, params: { ...params, rule: 'lucky', tourMove: 'jump' } })).toEqual(['There is no rule called "lucky".', 'There is no tour move called "jump".']);
    expect(problems({ ...config, params: { ...params, cooling: { ...params.cooling, fixed: { curve: 'steep', start: '1', end: 0 } } } })).toEqual([
      'There is no cooling curve called "steep".',
      '"params.cooling.fixed.start" must be a number.',
    ]);
    expect(problems({ ...config, params: { ...params, movesPerBlock: 0 } })[0]).toMatch(/moves per block/);
    // a step far wider than the picture would never find a place inside it
    expect(problems({ ...config, params: { ...params, step: 1e9 } })).toEqual([`The step size must be a number above 0 and at most ${annealLimits.step}.`]);
    expect(problems({ ...config, params: { ...params, stop: {} } })).toEqual(['"params.stop" is missing "generationLimit".']);
    expect(problems({ ...config, params: null })).toEqual(['"params" must be an object.']);
    expect(problems({ ...config, setup: [] })).toEqual(['"setup" must be an object.']);
    expect(problems({ v: 1, problem: 'anneal' })).toEqual(['"configuration" is missing "setup".', '"configuration" is missing "params".', '"configuration" is missing "seed".']);
  });
});
