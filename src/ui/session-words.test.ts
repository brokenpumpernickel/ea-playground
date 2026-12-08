import { describe, expect, it } from 'vitest';
import { cgpAlgorithm, cgpDefaultParams, cgpDefaultSetup, type CgpEvent, type CgpParams, type CgpSetup, type CgpState } from '../engine';
import { createRun } from '../run';
import { createFakeScheduler } from '../run/fake-scheduler';
import { createSessionCore, type ResetRequest } from './session-core.svelte';
import { generationWords, type ShellWords } from './shell';

const blockWords: ShellWords = { ...generationWords, cycle: 'block', cycles: 'blocks' };

const core = (words?: ShellWords) => {
  const run = createRun(cgpAlgorithm, { setup: cgpDefaultSetup, params: cgpDefaultParams, seed: 1 });
  return createSessionCore<CgpSetup, CgpParams, CgpState, CgpEvent, ResetRequest<CgpSetup, CgpParams>>(
    run,
    { scheduler: createFakeScheduler() },
    { resetSentence: () => 'This restarts the run.', ...(words ? { words: () => words } : {}) },
  ).session;
};

describe("the notices speak the algorithm's words", () => {
  const steps = (session: ReturnType<typeof core>) => {
    for (let k = 0; k < 3; k++) session.stepGeneration();
    session.requestReset({ setup: cgpDefaultSetup, seed: 2, params: cgpDefaultParams });
    const reset = session.resetNotice;
    session.cancelReset();
    session.scrubGeneration(-1);
    session.scrubGeneration(-1);
    session.changeParameters({ ...cgpDefaultParams, children: 2 });
    return [reset, session.discardNotice];
  };

  it('says generations unless told otherwise', () => {
    expect(core().words).toBe(generationWords);
    expect(steps(core())).toEqual([
      'This restarts the run and discards the 3 recorded generations (1–3).',
      'Generations 2–3 will be discarded. The run continues from generation 1 with the new settings.',
    ]);
  });

  it("says blocks for an algorithm that has blocks", () => {
    expect(steps(core(blockWords))).toEqual([
      'This restarts the run and discards the 3 recorded blocks (1–3).',
      'Blocks 2–3 will be discarded. The run continues from block 1 with the new settings.',
    ]);
  });
});
