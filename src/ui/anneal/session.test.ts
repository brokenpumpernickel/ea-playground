import { describe, expect, test } from 'vitest';
import { annealDefaults, annealAlgorithm, cutToTwo, replayBlock, statisticsOf } from '../../engine';
import { createRun } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { createCgpSession } from '../cgp/session.svelte';
import { menuEntries } from '../menu';
import { problemIds } from '../problems';
import { scrubModel } from '../scrub-model';
import { createSession } from '../session.svelte';
import type { SessionStart } from '../session-start';
import { createAnnealSession } from './session.svelte';
import { phasesOf } from './words';

const setup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] } as const;
const peaks = { problem: 'landscape', function: 'two-peaks' } as const;
/** A session on the Datasaurus, unless `fresh`: then the one the menu opens. */
const anneal = (fresh = false) => {
  const switches: SessionStart[] = [];
  const scheduler = createFakeScheduler();
  const config = fresh ? undefined : { setup, params: annealDefaults(setup).params, seed: 1 };
  const session = createAnnealSession({ scheduler, drawSeed: () => 777, onSwitch: (start) => switches.push(start), ...(config ? { config } : {}) });
  return { session, scheduler, switches };
};
/** The same run as the session's, to check it against. */
const reference = () => createRun(annealAlgorithm, { setup, params: annealDefaults(setup).params, seed: 1 });

describe('the menu', () => {
  test('lists simulated annealing after Cartesian GP', () => {
    expect(menuEntries.map((e) => e.id)).toEqual([...problemIds(), 'cgp', 'anneal', 'aco', 'pso']);
    expect(menuEntries.find((e) => e.id === 'anneal')!.name).toBe('Simulated annealing');
  });

  test('both other algorithms can leave for it, after asking', () => {
    for (const make of [createSession, createCgpSession]) {
      const switches: SessionStart[] = [];
      const session = make({ scheduler: createFakeScheduler(), onSwitch: (start: SessionStart) => switches.push(start) });
      session.requestProblemSwitch('anneal');
      expect(session.resetNotice).toBe('Switching to the problem Simulated annealing restarts the run from generation 0. Nothing recorded will be lost.');
      session.confirmReset();
      expect(switches).toEqual([{ algorithm: 'anneal' }]);
    }
  });

  test('and it can leave for them, saying blocks', () => {
    const { session, switches } = anneal();
    session.stepGeneration();
    session.requestProblemSwitch('goldberg');
    expect(session.resetNotice).toBe('Switching to the problem Goldberg x² restarts the run from block 0 and discards the 1 recorded block (1).');
    session.confirmReset();
    expect(switches[0]).toMatchObject({ algorithm: 'ga', config: { problem: 'goldberg' } });
    session.requestProblemSwitch('cgp');
    session.confirmReset();
    expect(switches[1]).toEqual({ algorithm: 'cgp' });
    session.requestProblemSwitch('anneal');
    expect(session.pendingReset).toBeUndefined();
  });
});

describe("a move's steps", () => {
  test('include the statistics only where there are statistics to keep', () => {
    expect(phasesOf('datasaurus').map(([, label]) => label)).toEqual(['Propose', 'Judge', 'Statistics', 'Apply']);
    expect(phasesOf('landscape').map(([, label]) => label)).toEqual(['Propose', 'Judge', 'Apply']);
    expect(phasesOf('tsp')).toHaveLength(3);
  });
});

describe('the three examples', () => {
  test('begin with the walker on two peaks', () => {
    const { session } = anneal(true);
    expect(session.run.setup).toEqual(peaks);
    expect(session.seed).toBe(7);
    expect(session.parameters).toEqual(annealDefaults(peaks).params);
    expect(session.brand.chip).toBe('Landscape');
    expect(session.words.cycleButton).toBe('20 moves');
    expect(session.heading).toEqual({ title: 'Block 0 of 100', detail: 'the start · T = 0.3' });
    expect(session.positionText).toBe('Block 0, the starting place');
    expect(session.stages.map(([, label]) => label)).toEqual(['Propose', 'Judge', 'Apply']);
  });

  test('are chosen in the panel, each starting with its own rule, settings and seed', () => {
    const { session } = anneal(true);
    session.setRule('greedy');
    session.stepGeneration();
    session.requestExample('landscape'); // the one running: nothing to ask
    expect(session.pendingReset).toBeUndefined();
    session.requestExample('datasaurus');
    expect(session.resetNotice).toBe('Changing the example restarts the run from block 0 and discards the 1 recorded block (1).');
    session.confirmReset();
    expect(session.run.setup).toEqual(setup);
    expect(session.seed).toBe(1);
    // the Datasaurus starts with the paper's rule, whatever was chosen before
    expect(session.parameters).toEqual(annealDefaults(setup).params);
    expect(session.parameters.rule).toBe('fixed');
    session.requestExample('landscape');
    session.confirmReset();
    expect(session.run.setup).toEqual(peaks);
    expect(session.seed).toBe(7);
  });

  test('give another function its own temperatures, step and length, with the same seed', () => {
    const { session } = anneal(true);
    session.newSeed();
    session.setRule('fixed');
    const rastrigin = { problem: 'landscape', function: 'rastrigin' } as const;
    session.requestSetup(rastrigin);
    expect(session.resetNotice).toMatch(/^Changing the function restarts/);
    session.confirmReset();
    expect(session.seed).toBe(777);
    expect(session.parameters).toEqual({ ...annealDefaults(rastrigin).params, rule: 'fixed' });
  });
});

describe('the tour', () => {
  test('changes the kind of move at the next block, and the map only by starting again', () => {
    const { session } = anneal(true);
    session.requestExample('tsp');
    session.confirmReset();
    expect(session.brand.chip).toBe('TSP');
    expect(session.seed).toBe(3);
    session.stepStage();
    session.setTourMove('swap');
    expect(session.pending).toEqual(['move']);
    expect(session.screen.params.tourMove).toBe('inversion');
    session.stepGeneration();
    session.stepStage();
    expect(session.screen.params.tourMove).toBe('swap');
    const ulysses = { problem: 'tsp', map: { instance: 'ulysses16', n: 10, seed: 1 } } as const;
    session.requestSetup(ulysses);
    expect(session.resetNotice).toMatch(/^Changing the map restarts/);
    session.confirmReset();
    expect(session.parameters).toEqual({ ...annealDefaults(ulysses).params, rule: 'metropolis' });
  });
});

describe('the annealing session', () => {
  test('names itself and what it shows', () => {
    const { session } = anneal();
    expect(session.seed).toBe(1);
    expect(session.brand).toEqual({ id: 'anneal', name: 'Simulated annealing', logo: 'T↓', subtitle: 'Move the points into a shape, keep the statistics', chip: 'Datasaurus' });
    expect(session.stages.map(([, label]) => label)).toEqual(['Propose', 'Judge', 'Statistics', 'Apply']);
    expect(session.words).toMatchObject({ cycle: 'block', microButton: 'Step', stageButton: 'Move', cycleButton: '1,000 moves', limit: 'end of the schedule' });
    expect(session.heading).toEqual({ title: 'Block 0 of 300', detail: 'the start · T = 0.4' });
    expect(session.positionText).toBe('Block 0, the starting points');
    expect(session.screen.so.moves).toBe(0);
    expect(session.screen.so.last).toBeUndefined();
  });

  test('steps through a move: the ribbon, the heading and the position follow', () => {
    const { session } = anneal();
    const at = () => [session.ribbonAt, session.heading.detail, session.positionText];
    session.stepMicro();
    expect(at()).toEqual([0, 'move 1 of 1,000 · T = 0.4', 'Block 1, move 1, Propose']);
    expect(session.screen.so.last!.judge).toBeUndefined();
    session.stepMicro();
    expect(at()).toEqual([1, 'move 1 of 1,000 · T = 0.4', 'Block 1, move 1, Judge']);
    session.stepMicro();
    session.stepMicro();
    expect(at()).toEqual([3, 'move 1 of 1,000 · T = 0.4', 'Block 1, move 1, Apply']);
    expect(session.screen.so.moves).toBe(1);
    session.stepStage();
    expect(at()).toEqual([3, 'move 2 of 1,000 · T = 0.4', 'Block 1, move 2, Apply']);
    session.stepGeneration();
    expect(session.heading).toEqual({ title: 'Block 1 of 300', detail: 'complete · 1,000 moves · T = 0.4' });
    expect(session.screen.so.moves).toBe(1000);
  });

  test("shows exactly the engine's run at the cursor", () => {
    const { session } = anneal();
    const run = reference();
    session.stepGeneration();
    session.stepGeneration();
    run.forwardCycle();
    run.forwardCycle();
    expect(session.screen.so.solution).toEqual(run.snapshot(2).state.solution);
    session.stepStage();
    run.forwardStage();
    expect(session.screen.so).toEqual(replayBlock(setup, run.view().before!, run.view().events));
    session.scrubGeneration(-1);
    expect(session.screen.cycle).toBe(2);
    expect(session.screen.so.solution).toEqual(run.snapshot(2).state.solution);
  });

  test('keeps the statistics on screen', () => {
    const { session } = anneal();
    session.runUntilStop();
    expect(session.screen.cycle).toBe(300);
    expect(session.status.stops).toEqual(['generation-limit']);
    const solution = session.screen.so.solution;
    if (solution.kind !== 'points') throw new Error('not points');
    expect(statisticsOf(solution.points).map(cutToTwo)).toEqual([54.26, 47.83, 16.76, 26.93, -0.06]);
    // the history bar names blocks
    expect(scrubModel(session.run, 1440, { start: session.startName, stage: session.stageName, short: session.words.short }).labels.length).toBeGreaterThan(0);
  }, 60_000);

  test('changes the rule at the next block, and the target only by starting again', () => {
    const { session } = anneal();
    session.stepStage();
    session.setRule('metropolis');
    expect(session.pending).toEqual(['rule']);
    expect(session.screen.params.rule).toBe('fixed');
    session.stepGeneration();
    session.stepStage();
    expect(session.screen.params.rule).toBe('metropolis');
    expect(session.heading.detail).toBe('move 1 of 1,000 · T = 1.96');
    session.setRule('greedy');
    session.stepGeneration();
    session.stepStage();
    expect(session.heading.detail).toBe('move 1 of 1,000 · no temperature');

    session.requestSetup({ ...setup }); // the running setup: nothing to ask
    expect(session.pendingReset).toBeUndefined();
    session.requestSetup({ ...setup, target: 'circle' });
    expect(session.resetNotice).toBe('Changing the target restarts the run from block 0 and discards the 3 recorded blocks (1–3).');
    session.cancelReset();
    expect(session.run.setup).toEqual(setup);
    session.requestSetup({ ...setup, start: 'cloud' });
    expect(session.resetNotice).toMatch(/^Changing the start restarts/);
    session.confirmReset();
    expect(session.lastCycle).toBe(0);
    expect(session.run.setup).toEqual({ ...setup, start: 'cloud' });
    expect(session.screen.params.rule).toBe('greedy');
  });
});
