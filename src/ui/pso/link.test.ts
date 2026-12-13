import { describe, expect, test } from 'vitest';
import { psoAlgorithm, psoDefaults, psoSetupOf, type PsoParams, type PsoSetup } from '../../engine';
import { createRun } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { encodeConfig } from '../run-config';
import { longLinkLimit, startupOf } from '../share-link';
import { psoConfigOf } from './link';
import { createPsoSession } from './session.svelte';

const setups: PsoSetup[] = [psoSetupOf('two-peaks'), { function: 'himmelblau', particles: 7, velocities: 'zero' }];
const problems = (json: unknown) => {
  const made = startupOf(encodeConfig(json as { v: 1; problem: string }));
  return made.kind === 'invalid' ? made.problems : [`accepted as ${made.kind}`];
};
const peaks = setups[0]!;
const good = () => psoConfigOf(peaks, psoDefaults(peaks).params, 1);

describe('a link to a swarm run', () => {
  test.each(setups)('opens the same run: $function', (setup) => {
    const params: PsoParams = { ...psoDefaults(setup).params, fall: true, inertia: 0.9, c1: 2, topology: 'ring', boundary: 'reflect', vmax: 0.2, stop: { generationLimit: 40, atOptimum: true, epsilon: 0.01 } };
    const made = startupOf(encodeConfig(psoConfigOf(setup, params, 12)));
    expect(made).toEqual({ kind: 'pso', config: { setup, params, seed: 12 } });
    if (made.kind !== 'pso') return;
    const end = (config: { setup: PsoSetup; params: PsoParams; seed: number }) => {
      const run = createRun(psoAlgorithm, config);
      run.forwardCycle();
      run.forwardCycle();
      return run.snapshot(2).state;
    };
    expect(end(made.config)).toEqual(end({ setup, params, seed: 12 }));
  });

  test('is what the session shares, waiting changes included, and stays short', () => {
    const session = createPsoSession({ scheduler: createFakeScheduler(), config: { setup: setups[1]!, params: psoDefaults(setups[1]!).params, seed: 5 } });
    session.stepMicro();
    session.setParameters({ ...session.parameters, boundary: 'fly' });
    expect(session.shareConfig).toMatchObject({ v: 1, problem: 'pso', seed: 5, params: { boundary: 'fly' } });
    const link = encodeConfig(session.shareConfig);
    expect(startupOf(link)).toMatchObject({ kind: 'pso', config: { setup: setups[1], seed: 5, params: { boundary: 'fly' } } });
    expect(link.length).toBeLessThan(longLinkLimit / 4);
  });

  test('says what is wrong with a damaged one', () => {
    const config = good();
    expect(problems({ ...config, extra: 1 })).toEqual(['"configuration" has an unknown key "extra".']);
    expect(problems({ ...config, seed: -1 })).toEqual(['The seed must be a whole number from 0 to 4294967295.']);
    expect(problems({ ...config, setup: { ...config.setup, particles: '20' } })).toEqual(['"setup.particles" must be a number.']);
    expect(problems({ ...config, setup: { ...config.setup, particles: 1, function: 'flat' } })).toEqual([
      'The function must be one of single-peak, two-peaks, rastrigin, himmelblau.',
      'The number of particles must be a whole number from 2 to 60.',
    ]);
    expect(problems({ ...config, setup: { function: 'rastrigin', particles: 20 } })).toEqual(['"setup" is missing "velocities".']);
  });

  test('refuses parameters the drawer would refuse', () => {
    const config = good();
    const params = config.params;
    expect(problems({ ...config, params: { ...params, topology: 'star', boundary: 'wrap', fall: 'no' } })).toEqual([
      '"params.fall" must be true or false.',
      'There is no topology called "star".',
      'There is no boundary rule called "wrap".',
    ]);
    expect(problems({ ...config, params: { ...params, c2: 9 } })).toEqual(['c₂ must be a number from 0 to 4.']);
    expect(problems({ ...config, params: { ...params, inertia: '1' } })).toEqual(['"params.inertia" must be a number.']);
    expect(problems({ ...config, params: { ...params, stop: { generationLimit: 100, atOptimum: false } } })).toEqual(['"params.stop" is missing "epsilon".']);
    expect(problems({ ...config, params: { ...params, stop: { ...params.stop, epsilon: 0 } } })).toEqual(['ε must be a number greater than 0.']);
    expect(problems({ v: 1, problem: 'pso' })).toEqual(['"configuration" is missing "setup".', '"configuration" is missing "params".', '"configuration" is missing "seed".']);
  });
});
