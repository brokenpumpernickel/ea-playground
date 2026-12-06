import { describe, expect, test } from 'vitest';
import { cgpDefaultParams, cgpDefaultSeed, cgpDefaultSetup, type CgpParams, type CgpSetup } from '../../engine';
import { encodeConfig } from '../run-config';
import { linkFor, startupOf } from '../share-link';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { cgpConfigOf, type CgpRunConfig } from './link';
import { createCgpSession } from './session.svelte';

const config = cgpConfigOf(cgpDefaultSetup, cgpDefaultParams, cgpDefaultSeed);

/** The link for a configuration after `change` has damaged a copy of it. */
const edited = (change: (copy: Record<string, any>) => void): string => {
  const copy = structuredClone(config) as unknown as Record<string, any>;
  change(copy);
  return encodeConfig(copy as unknown as CgpRunConfig);
};
const problemsOf = (hash: string): readonly string[] => {
  const startup = startupOf(hash);
  return startup.kind === 'invalid' ? startup.problems : [`(not reported: ${startup.kind})`];
};

describe('a link that carries a Cartesian program', () => {
  test('says the problem, the setup, the parameters and the seed', () => {
    expect(config).toEqual({ v: 1, problem: 'cgp', setup: { task: 'quartic', rows: 3, cols: 6, xor: true }, params: cgpDefaultParams, seed: 42 });
  });

  test('every setting comes back as it was', () => {
    const setup: CgpSetup = { task: 'full-adder', rows: 5, cols: 10, xor: false };
    const params: CgpParams = { children: 8, mutation: { enabled: false, probability: 0.125 }, acceptEqual: false, stop: { generationLimit: 350 } };
    const other = cgpConfigOf(setup, params, 4294967295);
    expect(startupOf(encodeConfig(other))).toEqual({ kind: 'cgp', config: other });
    expect(startupOf(linkFor('https://example.org/ea/', other).replace('https://example.org/ea/', ''))).toEqual({ kind: 'cgp', config: other });
  });

  test('the run a session shares is the one it opens again, number for number', () => {
    const first = createCgpSession({ scheduler: createFakeScheduler(), config: { setup: { task: 'parity', rows: 2, cols: 4, xor: true }, params: { ...cgpDefaultParams, children: 3 }, seed: 7 } });
    const startup = startupOf(encodeConfig(first.shareConfig));
    expect(startup.kind).toBe('cgp');
    if (startup.kind !== 'cgp') return;
    const second = createCgpSession({ scheduler: createFakeScheduler(), config: startup.config });
    for (let k = 0; k < 20; k++) {
      first.stepGeneration();
      second.stepGeneration();
    }
    expect(second.view.after).toEqual(first.view.after);
    expect(second.run.parameters).toEqual(first.run.parameters);
  });

  test('a change that waits for the next generation is in the link, as the drawer shows it', () => {
    const session = createCgpSession({ scheduler: createFakeScheduler() });
    session.stepGeneration();
    session.changeParameters({ ...cgpDefaultParams, children: 2 });
    expect(session.shareConfig.params.children).toBe(2);
  });
});

describe('a bad link is said in words', () => {
  test('a setup the app cannot build', () => {
    expect(problemsOf(edited((c) => (c.setup.task = 'septic')))).toEqual(['The task must be one of "quadratic", "quartic", "sextic", "half-adder", "parity", "full-adder".']);
    expect(problemsOf(edited((c) => (c.setup.rows = 6)))).toEqual(['Rows must be a whole number from 1 to 5.']);
    expect(problemsOf(edited((c) => (c.setup.cols = 0)))).toEqual(['Columns must be a whole number from 1 to 10.']);
  });

  test('parameters the app cannot use, with every problem named', () => {
    expect(
      problemsOf(
        edited((c) => {
          c.params.children = 9;
          c.params.mutation.probability = 2;
        }),
      ),
    ).toEqual(['Children must be a whole number from 1 to 8.', 'The mutation probability must be a number from 0 to 1.']);
  });

  test('a seed that is not one, a missing part and an unknown key', () => {
    expect(problemsOf(edited((c) => (c.seed = -1)))).toEqual(['The seed must be a whole number from 0 to 4294967295.']);
    expect(problemsOf(edited((c) => delete c.params))).toEqual(['"configuration" is missing "params".']);
    expect(problemsOf(edited((c) => (c.options = {})))).toEqual(['"configuration" has an unknown key "options".']);
    expect(problemsOf(edited((c) => (c.v = 3)))).toEqual(['The configuration says it is version 3, but the link says v1.']);
  });

  test('a damaged link is reported as for any other', () => {
    expect(problemsOf(encodeConfig(config).slice(0, 30))).toEqual(['The link could not be read: it is cut short or damaged. Copy it again from the original.']);
  });
});
