import { describe, expect, test } from 'vitest';
import { acoDefaults, acoSetupOf, defaultTau0 } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { presetFromData, presets } from './presets';
import { preset } from './presets-support';
import { createAcoSession } from './session.svelte';

describe('the presets as files', () => {
  test('are eight, in order, with names that fit under the algorithm’s', () => {
    expect(presets.map((p) => p.id)).toEqual([
      '01-burma-all-ants',
      '02-burma-best-so-far',
      '03-burma-max-min',
      '04-burma-pheromone-only',
      '05-burma-distance-only',
      '06-berlin-all-ants',
      '07-peaks-empty-corners',
      '08-rastrigin-all-ants',
    ]);
    for (const p of presets) expect(p.name.length, p.id).toBeLessThanOrEqual(36);
  });

  test('change only what their lesson is about from the example’s usual settings', () => {
    const changed = Object.fromEntries(
      presets.map((p) => {
        const usual = acoDefaults(p.setup).params;
        const params = (Object.keys(usual) as (keyof typeof usual)[]).filter((key) => JSON.stringify(usual[key]) !== JSON.stringify(p.params[key]));
        const start = p.setup.problem === 'tsp' ? acoSetupOf('tsp', p.setup.map) : acoSetupOf('grid', p.setup.function);
        const setup = (Object.keys(start) as (keyof typeof start)[]).filter((key) => JSON.stringify(start[key]) !== JSON.stringify(p.setup[key as keyof typeof p.setup]));
        return [p.id, [...params, ...setup]];
      }),
    );
    expect(changed).toEqual({
      '01-burma-all-ants': [],
      '02-burma-best-so-far': ['rule'],
      '03-burma-max-min': ['rule', 'bounds', 'tau0'],
      '04-burma-pheromone-only': ['beta'],
      '05-burma-distance-only': ['alpha'],
      '06-berlin-all-ants': [],
      '07-peaks-empty-corners': ['rule'],
      '08-rastrigin-all-ants': [],
    });
    // MAX–MIN starts at its own default, τmax of the nearest-neighbour tour
    const mm = preset('03-burma-max-min');
    expect(mm.setup.tau0).toBe(defaultTau0(mm.setup, mm.params));
    expect(mm.seed).toBe(preset('02-burma-best-so-far').seed);
  });

  test('a file with something wrong in it says which and what', () => {
    expect(() => presetFromData('x', { v: 1, problem: 'anneal' })).toThrow('Preset "x": "problem" must be "aco".');
    expect(() => presetFromData('x', { v: 1, problem: 'aco', name: 'n', lesson: '', lookFor: 'l' })).toThrow('"lesson" must be a non-empty text.');
    expect(() => presetFromData('x', { v: 1, problem: 'aco', name: 'n', lesson: 'l', lookFor: 'l' })).toThrow('"configuration" is missing "setup".');
  });

  test('loads whole, after the usual question, and its name goes when a setting changes', () => {
    const session = createAcoSession({ scheduler: createFakeScheduler() });
    const corners = preset('07-peaks-empty-corners');
    session.requestPreset(corners);
    expect(session.resetNotice).toMatch(/^Loading the preset “Two peaks: ranked, the empty corners” restarts the run from iteration 0./);
    session.confirmReset();
    expect(session.run.setup).toEqual(corners.setup);
    expect(session.parameters).toEqual(corners.params);
    expect(session.run.seed).toBe(6);
    expect(session.brand).toMatchObject({ chip: 'Grid', subtitle: 'Preset: Two peaks: ranked, the empty corners', namesPreset: true });
    session.setRule('all');
    expect(session.presetName).toBeUndefined();
  });
});
