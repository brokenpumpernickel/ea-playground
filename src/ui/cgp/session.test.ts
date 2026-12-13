import { describe, expect, test } from 'vitest';
import { cgpDefaultParams } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { menuEntries } from '../menu';
import { problemIds } from '../problems';
import { scrubModel } from '../scrub-model';
import { createSession } from '../session.svelte';
import type { SessionStart } from '../session-start';
import { createCgpSession } from './session.svelte';

const cgp = () => {
  const switches: SessionStart[] = [];
  const scheduler = createFakeScheduler();
  const session = createCgpSession({ scheduler, drawSeed: () => 777, onSwitch: (start) => switches.push(start) });
  return { session, scheduler, switches };
};
const ga = () => {
  const switches: SessionStart[] = [];
  const session = createSession({ scheduler: createFakeScheduler(), drawSeed: () => 777, onSwitch: (start) => switches.push(start) });
  return { session, switches };
};

describe('the menu', () => {
  test('lists the GA problems and then Cartesian GP', () => {
    expect(menuEntries.map((e) => e.id).slice(0, problemIds().length + 1)).toEqual([...problemIds(), 'cgp']);
    expect(menuEntries.find((e) => e.id === 'cgp')!.name).toBe('Cartesian GP');
  });
});

describe('leaving the GA for Cartesian GP', () => {
  test('asks first, and changes nothing until confirmed', () => {
    const { session, switches } = ga();
    session.stepGeneration();
    session.stepGeneration();
    session.requestProblemSwitch('cgp');
    expect(session.resetNotice).toBe('Switching to the problem Cartesian GP restarts the run from generation 0 and discards the 2 recorded generations (1–2).');
    expect(switches).toEqual([]);
    session.cancelReset();
    expect(session.pendingReset).toBeUndefined();
    expect(session.lastCycle).toBe(2);
    expect(session.brand.id).toBe('goldberg');
  });

  test('confirmed, it hands over to the app and leaves its own run alone', () => {
    const { session, switches } = ga();
    session.stepGeneration();
    session.requestProblemSwitch('cgp');
    session.confirmReset();
    expect(switches).toEqual([{ algorithm: 'cgp' }]);
    expect(session.lastCycle).toBe(1);
    expect(session.pendingReset).toBeUndefined();
  });
});

describe('the Cartesian GP session', () => {
  test('starts with the defaults and names itself', () => {
    const { session } = cgp();
    expect(session.seed).toBe(42);
    expect(session.lastCycle).toBe(0);
    expect(session.brand).toEqual({ id: 'cgp', name: 'Cartesian GP', logo: 'ƒ⊞', subtitle: 'Evolve a formula · 21 points · + − × ÷', chip: 'x⁴ + x³ + x² + x' });
    expect(session.stages).toEqual([['mutation', 'Mutation'], ['evaluation', 'Evaluation'], ['selection', 'Selection']]);
    expect(session.startName).toBe('initial program');
    expect(session.run.parameters).toEqual(cgpDefaultParams);
  });

  test('a circuit says so', () => {
    const session = createCgpSession({ scheduler: createFakeScheduler(), config: { setup: { task: 'half-adder', rows: 2, cols: 3, xor: false }, params: cgpDefaultParams, seed: 3 } });
    expect(session.brand).toMatchObject({ subtitle: 'Evolve a circuit · AND OR NAND NOR', chip: 'Half adder' });
  });

  test('steps by micro-step, stage and generation, and back', () => {
    const { session } = cgp();
    session.stepMicro();
    expect(session.view).toMatchObject({ stage: 'mutation', position: { cycle: 1, stage: 0, micro: 0 }, micros: 4 });
    session.stepMicro();
    expect(session.view.position.micro).toBe(1);
    session.stepStage();
    expect(session.view).toMatchObject({ stage: 'mutation', position: { micro: 4 } });
    session.stepGeneration();
    expect(session.view).toMatchObject({ stage: 'selection', position: { cycle: 1, micro: 1 } });
    expect(session.atCycleEnd).toBe(true);
    session.backStage();
    expect(session.view.stage).toBe('evaluation');
  });

  test('plays, pauses when the program is solved, and says why', () => {
    const { session, scheduler } = cgp();
    session.setSlider(3);
    session.play();
    let ticks = 0;
    while (session.status.playing && ticks++ < 2000) scheduler.fire();
    expect(session.status.pausedBecause).toBe('stop-criterion');
    expect(session.status.stops).toEqual(['solved']);
    expect(session.lastCycle).toBe(229);
  });

  test('history: scrubbing, the live end, and a parameter change in the past asks first', () => {
    const { session } = cgp();
    for (let g = 0; g < 3; g++) session.stepGeneration();
    session.scrubTo({ cycle: 1, stage: 2, micro: 1 });
    expect(session.atLive).toBe(false);
    expect(session.changeParameters({ ...cgpDefaultParams, children: 2 })).toEqual({ status: 'needs-confirmation' });
    expect(session.discardNotice).toBe('Generations 2–3 will be discarded. The run continues from generation 1 with the new settings.');
    session.confirmChange();
    expect(session.lastCycle).toBe(1);
    session.stepGeneration();
    expect(session.run.layout(2)[0]!.micros).toBe(2);
    session.scrubGeneration(-1);
    session.returnToLive();
    expect(session.atLive).toBe(true);
  });

  test('reset keeps the seed, a new seed starts over', () => {
    const { session } = cgp();
    session.stepGeneration();
    session.reset();
    expect([session.seed, session.lastCycle]).toEqual([42, 0]);
    session.newSeed();
    expect([session.seed, session.lastCycle]).toEqual([777, 0]);
  });

  test('switching to a GA problem asks first, then hands over that problem\'s defaults', () => {
    const { session, switches } = cgp();
    session.stepGeneration();
    session.requestProblemSwitch('cgp');
    expect(session.pendingReset).toBeUndefined();
    session.requestProblemSwitch('knapsack');
    expect(session.resetNotice).toBe('Switching to the problem Knapsack restarts the run from generation 0 and discards the 1 recorded generation (1).');
    expect(session.resetReason).toContain('starting program');
    session.confirmReset();
    expect(switches).toHaveLength(1);
    const start = switches[0]!;
    expect(start.algorithm).toBe('ga');
    const next = createSession({ scheduler: createFakeScheduler(), config: start.algorithm === 'ga' ? start.config : undefined });
    expect(next.brand).toMatchObject({ id: 'knapsack', name: 'Knapsack' });
    expect(next.seed).toBe(42);
    expect(session.lastCycle).toBe(1);
  });

  test('leaving stops the playback of the run left behind', () => {
    const { session, scheduler } = cgp();
    session.play();
    session.requestProblemSwitch('goldberg');
    session.confirmReset();
    expect(session.status.playing).toBe(false);
    expect(scheduler.pendingDelays()).toEqual([]);
  });

  test('the history bar speaks of the initial program and the CGP stages', () => {
    const { session } = cgp();
    const words = { start: session.startName, stage: session.stageName };
    expect(scrubModel(session.run, 100, words).valueText).toBe('Generation 0, initial program');
    session.stepMicro();
    session.stepStage();
    session.stepMicro();
    session.stepMicro();
    expect(scrubModel(session.run, 100, words).valueText).toBe('Generation 1, stage 2 Evaluation, micro-step 1 of 4');
  });
});
