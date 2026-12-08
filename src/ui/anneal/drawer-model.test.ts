import { describe, expect, test } from 'vitest';
import { annealDefaults, type AnnealSetup } from '../../engine';
import { annealDraftOf, choose, chooseRule, rescales, resetChanges, toAnnealParams, toAnnealSetup, validateAnnealDraft, type AnnealDraft } from './drawer-model';
import { exampleSetups } from './session.svelte';

const land: AnnealSetup = { problem: 'landscape', function: 'two-peaks' };
const params = annealDefaults(land).params;
const running = { setup: land, params: { ...params, movesPerBlock: 33 }, seed: 7 };
const draft = (change: Partial<AnnealDraft> = {}): AnnealDraft => ({ ...annealDraftOf(running.setup, running.params, running.seed), ...change });

describe('the drawer’s form', () => {
  test('says what is running, and says it back', () => {
    expect(draft()).toMatchObject({ problem: 'landscape', function: 'two-peaks', seed: '7', movesPerBlock: '33', blocks: '100', step: '1', rule: 'metropolis' });
    expect(draft().cooling.metropolis).toEqual({ curve: 'geometric', start: '0.3', end: '0.01' });
    expect(toAnnealSetup(draft())).toEqual(land);
    expect(toAnnealParams(draft())).toEqual(running.params);
    for (const setup of Object.values(exampleSetups)) {
      const defaults = annealDefaults(setup);
      const made = annealDraftOf(setup, defaults.params, defaults.seed);
      expect(toAnnealSetup(made)).toEqual(setup);
      expect(toAnnealParams(made)).toEqual(defaults.params);
      expect(validateAnnealDraft(made)).toEqual({});
      expect(resetChanges(made, setup, defaults.seed)).toEqual([]);
    }
  });

  test('names the settings that need a restart', () => {
    expect(resetChanges(draft({ seed: '8' }), land, 7)).toEqual(['seed']);
    expect(resetChanges(draft({ function: 'rastrigin', seed: '8' }), land, 7)).toEqual(['function', 'seed']);
    expect(resetChanges(draft({ problem: 'datasaurus' }), land, 7)).toEqual(['problem']);
    expect(resetChanges(draft({ movesPerBlock: '5' }), land, 7)).toEqual([]);
  });

  test('refuses what cannot be run, field by field', () => {
    const bad = draft({ seed: '-1', movesPerBlock: '0', blocks: '2001', step: '0', cooling: { metropolis: { curve: 'geometric', start: '0', end: '' }, fixed: { curve: 'linear', start: '1.5', end: '0' } } });
    expect(validateAnnealDraft(bad)).toEqual({
      seed: 'The seed must be a whole number from 0 to 4294967295.',
      movesPerBlock: 'Moves per block must be a whole number from 1 to 1,000.',
      blocks: 'The number of blocks must be a whole number from 1 to 2,000.',
      step: 'The step size must be a number above 0 and at most 100.',
      'metropolis-start': 'A geometric schedule needs a temperature above 0.',
      'metropolis-end': 'A temperature must be a number of 0 or more.',
      'fixed-start': 'A chance must be a number from 0 to 1.',
    });
    expect(validateAnnealDraft(draft({ cooling: { metropolis: { curve: 'linear', start: '0', end: '0' }, fixed: { curve: 'geometric', start: '0.5', end: '0' } } }))).toEqual({
      'fixed-end': 'A geometric schedule needs a temperature above 0.',
    });
  });

  test('asks of a map only what that map uses', () => {
    const tour = annealDraftOf(exampleSetups.tsp, annealDefaults(exampleSetups.tsp).params, 3);
    const map = (instance: string, n: string, seed: string) => validateAnnealDraft({ ...tour, map: { instance, n, seed }, step: 'x' });
    expect(map('berlin52', '', '')).toEqual({}); // a tour takes no step either
    expect(map('circle', '4', '')).toEqual({ mapN: 'The number of cities must be a whole number from 5 to 15.' });
    expect(map('random', '10', '1.5')).toEqual({ mapSeed: 'The map’s seed must be a whole number of 0 or more.' });
    expect(toAnnealSetup({ ...tour, map: { instance: 'berlin52', n: '', seed: '' } })).toEqual({ problem: 'tsp', map: { instance: 'berlin52', n: 10, seed: 1 } });
  });

  test('takes up another function’s temperatures, step and length, keeping the rule', () => {
    const rastrigin = choose(draft({ rule: 'greedy' }), running, { function: 'rastrigin' });
    const defaults = annealDefaults({ problem: 'landscape', function: 'rastrigin' }).params;
    expect(toAnnealParams(rastrigin)).toEqual({ ...defaults, rule: 'greedy' });
    expect(rastrigin.seed).toBe('7');
    expect(rescales(rastrigin, land)).toBe(true);
    // and gets the run's own back on choosing the running one again
    const back = choose(rastrigin, running, { function: 'two-peaks' });
    expect(rescales(back, land)).toBe(false);
    expect(back.movesPerBlock).toBe('33');
  });

  test('takes up another example whole, with its seed', () => {
    const saurus = choose(draft(), running, { problem: 'datasaurus' });
    expect(toAnnealSetup(saurus)).toEqual(exampleSetups.datasaurus);
    expect(toAnnealParams(saurus)).toEqual(annealDefaults(exampleSetups.datasaurus).params);
    expect(saurus.seed).toBe('1');
    const back = choose(saurus, running, { problem: 'landscape' });
    expect(toAnnealParams(back)).toEqual(running.params);
    expect(back.seed).toBe('7');
  });

  test('keeps the parameters for another target or start', () => {
    const saurus = { setup: exampleSetups.datasaurus, params: { ...annealDefaults(exampleSetups.datasaurus).params, movesPerBlock: 9 }, seed: 4 };
    const strokes = [[[1, 2], [3, 4]]] as const;
    const made = annealDraftOf(saurus.setup, saurus.params, saurus.seed, { strokes, fit: false });
    const own = choose(made, saurus, { target: 'drawing', start: 'cloud' });
    expect(own.movesPerBlock).toBe('9');
    expect(rescales(own, saurus.setup)).toBe(false);
    expect(toAnnealSetup(own)).toEqual({ problem: 'datasaurus', target: 'drawing', start: 'cloud', fit: false, drawing: strokes });
    // the drawing is there to choose after a look at another example too
    const there = choose(choose(made, saurus, { problem: 'tsp' }), saurus, { problem: 'datasaurus' });
    expect(there.drawing).toEqual(strokes);
  });

  test('shows the run’s temperatures again when the rule is changed', () => {
    const typed = draft({ cooling: { metropolis: { curve: 'geometric', start: 'abc', end: '1' }, fixed: { curve: 'linear', start: '9', end: '0' } } });
    const switched = chooseRule(typed, 'fixed', running.params);
    expect(switched.rule).toBe('fixed');
    expect(validateAnnealDraft(switched)).toEqual({});
    expect(toAnnealParams(switched).cooling).toEqual(running.params.cooling);
  });
});
