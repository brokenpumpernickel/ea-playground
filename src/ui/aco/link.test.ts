import { describe, expect, test } from 'vitest';
import { acoAlgorithm, acoDefaults, acoSetupOf, type AcoParams, type AcoSetup } from '../../engine';
import { createRun } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { encodeConfig } from '../run-config';
import { longLinkLimit, startupOf } from '../share-link';
import { acoConfigOf } from './link';
import { createAcoSession } from './session.svelte';

const setups: AcoSetup[] = [
  acoSetupOf('tsp', { instance: 'burma14', n: 14, seed: 1 }),
  { problem: 'tsp', map: { instance: 'random', n: 12, seed: 9 }, ants: 7, tau0: 0.5 },
  { problem: 'grid', function: 'himmelblau', values: 33, ants: 10, tau0: 2 },
];
const problems = (json: unknown) => {
  const made = startupOf(`#v1.${btoa(JSON.stringify(json)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`);
  return made.kind === 'invalid' ? made.problems : [`accepted as ${made.kind}`];
};
const burma = setups[0]!;
const good = () => acoConfigOf(burma, acoDefaults(burma).params, 1);

describe('a link to an ant colony run', () => {
  test.each(setups)('opens the same run: $problem', (setup) => {
    const params: AcoParams = { ...acoDefaults(setup).params, rule: 'ranked', ranked: 3, bounds: true, alpha: 1.5, stop: { generationLimit: 40, atOptimum: false } };
    const made = startupOf(encodeConfig(acoConfigOf(setup, params, 12)));
    expect(made).toEqual({ kind: 'aco', config: { setup, params, seed: 12 } });
    if (made.kind !== 'aco') return;
    const end = (config: { setup: AcoSetup; params: AcoParams; seed: number }) => {
      const run = createRun(acoAlgorithm, config);
      run.forwardCycle();
      run.forwardCycle();
      return run.snapshot(2).state;
    };
    expect(end(made.config)).toEqual(end({ setup, params, seed: 12 }));
  });

  test('is what the session shares, waiting changes included, and stays short', () => {
    const session = createAcoSession({ scheduler: createFakeScheduler(), config: { setup: setups[1]!, params: acoDefaults(setups[1]!).params, seed: 5 } });
    session.stepMicro();
    session.setRule('best-so-far');
    expect(session.shareConfig).toMatchObject({ v: 1, problem: 'aco', seed: 5, params: { rule: 'best-so-far' } });
    const link = encodeConfig(session.shareConfig);
    expect(startupOf(link)).toMatchObject({ kind: 'aco', config: { setup: setups[1], seed: 5, params: { rule: 'best-so-far' } } });
    expect(link.length).toBeLessThan(longLinkLimit / 4);
  });

  test('says what is wrong with a damaged one', () => {
    const config = good();
    expect(problems({ ...config, extra: 1 })).toEqual(['"configuration" has an unknown key "extra".']);
    expect(problems({ ...config, seed: 1.5 })).toEqual(['The seed must be a whole number from 0 to 4294967295.']);
    expect(problems({ ...config, setup: { ...config.setup, problem: 'knapsack' } })).toEqual(['The example must be tsp or grid.']);
    expect(problems({ ...config, setup: { ...config.setup, ants: '14', tau0: 0 } })).toEqual(['"setup.ants" must be a number.']);
    expect(problems({ ...config, setup: { ...config.setup, ants: 0, tau0: 0 } })).toEqual([
      'The number of ants must be a whole number from 1 to 100.',
      'The starting pheromone τ0 must be a number above 0.',
    ]);
    expect(problems({ ...config, setup: { ...config.setup, map: 'berlin52' } })).toEqual(['"setup.map" must be an object.']);
    expect(problems({ ...config, setup: { ...config.setup, map: { instance: 'circle', n: 99, seed: 1 } } })[0]).toMatch(/number of cities/);
    expect(problems({ ...config, setup: { problem: 'grid', function: 'flat', values: 41, ants: 20, tau0: 1 } })).toEqual(['There is no function called "flat".']);
    expect(problems({ ...config, setup: { problem: 'grid', function: 'rastrigin', values: 100, ants: 20, tau0: 1 } })).toEqual(['The number of values per variable must be a whole number from 8 to 64.']);
    expect(problems({ ...config, setup: { problem: 'grid', function: 'rastrigin', values: 41, ants: 20, tau0: 1, map: {} } })).toEqual(['"setup" has an unknown key "map".']);
  });

  test('refuses parameters the drawer would refuse', () => {
    const config = good();
    const params = config.params;
    expect(problems({ ...config, params: { ...params, rule: 'best-few', bounds: 'yes' } })).toEqual(['There is no update rule called "best-few".', '"params.bounds" must be true or false.']);
    expect(problems({ ...config, params: { ...params, rho: 0 } })).toEqual(['ρ must be a number above 0 and at most 1.']);
    expect(problems({ ...config, params: { ...params, alpha: '1' } })).toEqual(['"params.alpha" must be a number.']);
    expect(problems({ ...config, params: { ...params, stop: { generationLimit: 100 } } })).toEqual(['"params.stop" is missing "atOptimum".']);
    expect(problems({ ...config, params: { ...params, stop: { generationLimit: 5000, atOptimum: true } } })).toEqual(['The number of iterations must be a whole number from 1 to 2,000.']);
    expect(problems({ ...config, params: null })).toEqual(['"params" must be an object.']);
    expect(problems({ v: 1, problem: 'aco' })).toEqual(['"configuration" is missing "setup".', '"configuration" is missing "params".', '"configuration" is missing "seed".']);
  });
});
