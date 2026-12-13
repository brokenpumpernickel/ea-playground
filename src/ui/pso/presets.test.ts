import { describe, expect, test } from 'vitest';
import { psoDefaults, psoSetupOf } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { presetFromData, presets, type PsoPreset } from './presets';
import { createPsoSession } from './session.svelte';

const preset = (id: string): PsoPreset => presets.find((p) => p.id === id)!;

describe('the presets as files', () => {
  test('are eight, in order, with names that fit under the algorithm’s', () => {
    expect(presets.map((p) => p.id)).toEqual([
      '01-peaks-swarm',
      '02-peaks-ring',
      '03-peaks-w1-fly',
      '04-peaks-falling-w',
      '05-himmelblau-cognitive',
      '06-himmelblau-ring',
      '07-rastrigin-social',
      '08-rastrigin-swarm',
    ]);
    for (const p of presets) expect(p.name.length, p.id).toBeLessThanOrEqual(36);
  });

  test('change only what their lesson is about from the function’s usual settings', () => {
    const changed = Object.fromEntries(
      presets.map((p) => {
        const usual = psoDefaults(p.setup).params;
        const params = (Object.keys(usual) as (keyof typeof usual)[]).filter((key) => JSON.stringify(usual[key]) !== JSON.stringify(p.params[key]));
        const start = psoSetupOf(p.setup.function);
        const setup = (Object.keys(start) as (keyof typeof start)[]).filter((key) => key !== 'function' && start[key] !== p.setup[key]);
        return [p.id, [p.setup.function, ...params, ...setup, `seed ${p.seed}`]];
      }),
    );
    expect(changed).toEqual({
      '01-peaks-swarm': ['two-peaks', 'seed 1'],
      '02-peaks-ring': ['two-peaks', 'topology', 'seed 3'],
      '03-peaks-w1-fly': ['two-peaks', 'inertia', 'boundary', 'seed 1'],
      '04-peaks-falling-w': ['two-peaks', 'inertia', 'fall', 'c1', 'c2', 'seed 7'],
      '05-himmelblau-cognitive': ['himmelblau', 'c2', 'seed 1'],
      '06-himmelblau-ring': ['himmelblau', 'topology', 'seed 1'],
      '07-rastrigin-social': ['rastrigin', 'c1', 'seed 1'],
      '08-rastrigin-swarm': ['rastrigin', 'seed 1'],
    });
    // the fall goes to the usual end, 0.4
    expect(preset('04-peaks-falling-w').params).toMatchObject({ inertia: 0.9, inertiaEnd: 0.4, c1: 2, c2: 2 });
    expect(preset('05-himmelblau-cognitive').params.c2).toBe(0);
    expect(preset('07-rastrigin-social').params.c1).toBe(0);
  });

  test('a file with something wrong in it says which and what', () => {
    expect(() => presetFromData('x', { v: 1, problem: 'aco' })).toThrow('Preset "x": "problem" must be "pso".');
    expect(() => presetFromData('x', { v: 1, problem: 'pso', name: 'n', lesson: '', lookFor: 'l' })).toThrow('"lesson" must be a non-empty text.');
    expect(() => presetFromData('x', { v: 1, problem: 'pso', name: 'n', lesson: 'l', lookFor: 'l' })).toThrow('"configuration" is missing "setup".');
  });

  test('loads whole, after the usual question, and its name goes when a setting changes', () => {
    const session = createPsoSession({ scheduler: createFakeScheduler() });
    const ring = preset('06-himmelblau-ring');
    session.requestPreset(ring);
    expect(session.resetNotice).toMatch(/^Loading the preset “Himmelblau: the ring” restarts the run from iteration 0./);
    session.confirmReset();
    expect(session.run.setup).toEqual(ring.setup);
    expect(session.parameters).toEqual(ring.params);
    expect(session.run.seed).toBe(1);
    expect(session.brand).toMatchObject({ subtitle: 'Preset: Himmelblau: the ring', namesPreset: true });
    session.setParameters({ ...session.parameters, c1: 1 });
    expect(session.presetName).toBeUndefined();
  });
});
