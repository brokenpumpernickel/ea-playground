import { describe, expect, test } from 'vitest';
import { psoDefaults, psoSetupOf, type PsoParams } from '../../engine';
import { chooseFunction, isSetupField, psoDraftOf, rescales, resetChanges, toPsoParams, toPsoSetup, validatePsoDraft, vmaxText } from './drawer-model';

const setup = psoSetupOf('two-peaks');
const params: PsoParams = psoDefaults(setup).params;
const draft = psoDraftOf(setup, params, 1);

describe('the form', () => {
  test('reads a run back unchanged', () => {
    expect(toPsoSetup(draft)).toEqual(setup);
    expect(toPsoParams(draft)).toEqual(params);
    expect(validatePsoDraft(draft)).toEqual({});
  });

  test('a speed limit switched off is 0; switched on, its share', () => {
    expect(draft.vmaxOn).toBe(false);
    expect(draft.vmax).toBe('0.2');
    expect(toPsoParams({ ...draft, vmaxOn: true, vmax: '0.15' }).vmax).toBe(0.15);
    // a limit off is not checked
    expect(validatePsoDraft({ ...draft, vmax: 'x' })).toEqual({});
    expect(psoDraftOf(setup, { ...params, vmax: 0.3 }, 1)).toMatchObject({ vmaxOn: true, vmax: '0.3' });
  });

  test('the speed limit in the units of the function: a share of the range of 10', () => {
    expect(vmaxText({ ...draft, vmaxOn: true, vmax: '0.2' })).toBe('vmax = 2 in each of x and y');
    expect(vmaxText({ ...draft, vmaxOn: true, vmax: 'x' })).toBe('');
  });

  test('an ε switched off is kept but not checked', () => {
    expect(draft.atOptimum).toBe(false);
    expect(validatePsoDraft({ ...draft, epsilon: '0' })).toEqual({});
    expect(validatePsoDraft({ ...draft, atOptimum: true, epsilon: '0' })).toEqual({ epsilon: 'ε must be a number greater than 0.' });
  });
});

describe('invalid values are refused in words', () => {
  test.each([
    ['particles', '1', 'The number of particles must be a whole number from 2 to 60.'],
    ['particles', '', 'The number of particles must be a whole number from 2 to 60.'],
    ['seed', '-1', 'The seed must be a whole number from 0 to 4294967295.'],
    ['inertia', '2.5', 'w must be a number from 0 to 2.'],
    ['inertia', '', 'w must be a number from 0 to 2.'],
    ['c1', '-0.1', 'c₁ must be a number from 0 to 4.'],
    ['c2', 'x', 'c₂ must be a number from 0 to 4.'],
    ['iterations', '2.5', 'The number of iterations must be a whole number from 1 to 2,000.'],
  ] as const)('%s = “%s”', (field, text, message) => {
    expect(validatePsoDraft({ ...draft, [field]: text })).toEqual({ [field]: message });
  });

  test('w at the end only when w falls; the limit only when it is on', () => {
    expect(validatePsoDraft({ ...draft, inertiaEnd: '3' })).toEqual({});
    expect(validatePsoDraft({ ...draft, fall: true, inertiaEnd: '3' })).toEqual({ inertiaEnd: 'w at the end must be a number from 0 to 2.' });
    expect(validatePsoDraft({ ...draft, vmaxOn: true, vmax: '0' })).toEqual({ vmax: 'The speed limit must be a share of the range above 0 and at most 1.' });
    expect(validatePsoDraft({ ...draft, vmaxOn: true, vmax: '1.2' })).toEqual({ vmax: 'The speed limit must be a share of the range above 0 and at most 1.' });
  });

  test('which errors wait for a restart', () => {
    expect(['particles', 'seed'].map(isSetupField)).toEqual([true, true]);
    expect(['inertia', 'c1', 'vmax', 'iterations', 'epsilon'].map(isSetupField)).toEqual([false, false, false, false, false]);
  });
});

describe('the setup', () => {
  test('the changes that need a restart, by name', () => {
    expect(resetChanges(draft, setup, 1)).toEqual([]);
    expect(resetChanges({ ...draft, particles: '30', velocities: 'zero', seed: '7' }, setup, 1)).toEqual(['particles', 'velocities', 'seed']);
  });

  test('another function brings its own ε, and the parameters wait for its restart', () => {
    const himmelblau = chooseFunction(draft, { setup, params }, 'himmelblau');
    expect(himmelblau.function).toBe('himmelblau');
    expect(himmelblau.epsilon).toBe(String(psoDefaults(psoSetupOf('himmelblau')).params.stop.epsilon));
    expect(rescales(himmelblau, setup)).toBe(true);
    expect(rescales({ ...draft, particles: '30' }, setup)).toBe(false);
    // going back to the running one brings the run's ε back
    const back = chooseFunction({ ...himmelblau, epsilon: '5' }, { setup, params: { ...params, stop: { ...params.stop, epsilon: 0.004 } } }, 'two-peaks');
    expect(back.epsilon).toBe('0.004');
  });
});
