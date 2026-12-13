import { describe, expect, test } from 'vitest';
import { acoAlgorithm, acoDefaults, acoSetupOf, replayIteration } from '../../engine';
import { createRun } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { createAnnealSession } from '../anneal/session.svelte';
import { createCgpSession } from '../cgp/session.svelte';
import { menuEntries } from '../menu';
import { problemIds } from '../problems';
import { scrubModel } from '../scrub-model';
import { createSession } from '../session.svelte';
import type { SessionStart } from '../session-start';
import { createAcoSession } from './session.svelte';
import { iterationScale } from './tour-model';

const burma = acoSetupOf('tsp', { instance: 'burma14', n: 10, seed: 1 });
const peaks = acoSetupOf('grid', 'two-peaks');
/** The session the menu opens, unless given a configuration. */
const aco = (config?: Parameters<typeof createAcoSession>[0]['config']) => {
  const switches: SessionStart[] = [];
  const session = createAcoSession({ scheduler: createFakeScheduler(), drawSeed: () => 777, onSwitch: (start) => switches.push(start), ...(config ? { config } : {}) });
  return { session, switches };
};

describe('the menu', () => {
  test('lists ant colony optimisation after simulated annealing', () => {
    expect(menuEntries.map((e) => e.id)).toEqual([...problemIds(), 'cgp', 'anneal', 'aco', 'pso']);
    expect(menuEntries.find((e) => e.id === 'aco')!.name).toBe('Ant colony optimisation');
  });

  test('the other algorithms can leave for it, after asking', () => {
    for (const make of [createSession, createCgpSession, createAnnealSession]) {
      const switches: SessionStart[] = [];
      const session = make({ scheduler: createFakeScheduler(), onSwitch: (start: SessionStart) => switches.push(start) });
      session.requestProblemSwitch('aco');
      expect(session.resetNotice).toMatch(/^Switching to the problem Ant colony optimisation restarts the run from (generation|block) 0\. Nothing recorded will be lost\.$/);
      session.confirmReset();
      expect(switches).toEqual([{ algorithm: 'aco' }]);
    }
  });

  test('and it can leave for them, saying iterations', () => {
    const { session, switches } = aco();
    session.stepGeneration();
    session.requestProblemSwitch('goldberg');
    expect(session.resetNotice).toBe('Switching to the problem Goldberg x² restarts the run from iteration 0 and discards the 1 recorded iteration (1).');
    session.confirmReset();
    expect(switches[0]).toMatchObject({ algorithm: 'ga', config: { problem: 'goldberg' } });
    session.requestProblemSwitch('anneal');
    session.confirmReset();
    expect(switches[1]).toEqual({ algorithm: 'anneal' });
    session.requestProblemSwitch('aco');
    expect(session.pendingReset).toBeUndefined();
  });
});

describe('the ant colony session', () => {
  test('opens on burma14 with Ant System’s settings, and names itself', () => {
    const { session } = aco();
    expect(session.run.setup).toEqual(burma);
    expect(session.seed).toBe(1);
    expect(session.parameters).toEqual(acoDefaults(burma).params);
    expect(session.brand).toEqual({ id: 'aco', name: 'Ant colony optimisation', logo: 'τᵢⱼ', subtitle: 'Ants build tours; pheromone guides the next ones', chip: 'TSP' });
    expect(session.words).toMatchObject({ cycle: 'iteration', cycles: 'iterations', short: 'it', microButton: 'Step', stageButton: 'Ant', cycleButton: 'Iteration', limit: 'iteration limit' });
    expect(session.stages.map(([, label]) => label)).toEqual(['Ants build', 'Evaporate', 'Deposit']);
    expect(session.heading).toEqual({ title: 'Iteration 0 of 100', detail: 'the starting pheromone' });
    expect(session.positionText).toBe('Iteration 0, the starting pheromone');
    expect(session.screen.cycle).toBe(0);
    expect(session.screen.so.ants).toEqual([]);
  });

  test('steps through an iteration: a choice, an ant, evaporation, the deposits', () => {
    const { session } = aco();
    const at = () => [session.ribbonAt, session.heading.detail, session.positionText];
    session.stepMicro();
    expect(at()).toEqual([0, 'ant 1 of 14 · starts at city 1', 'Iteration 1, ant 1, the start']);
    expect(session.screen.so.current).toEqual({ ant: 1, path: [0] });
    session.stepMicro();
    expect(at()).toEqual([0, 'ant 1 of 14 · choice 1 of 13', 'Iteration 1, ant 1, choice 1']);
    expect(session.screen.so.current!.path).toHaveLength(2);
    session.stepStage();
    expect(at()).toEqual([0, 'ant 1 of 14 · choice 13 of 13', 'Iteration 1, ant 1, choice 13']);
    expect(session.screen.so.ants).toHaveLength(1);
    session.stepMicro();
    expect(at()).toEqual([0, 'ant 2 of 14 · starts at city 2', 'Iteration 1, ant 2, the start']);
    expect(session.screen.so.current).toEqual({ ant: 2, path: [1] });
    for (let k = 0; k < 13; k++) session.stepStage();
    session.stepMicro();
    expect(at()).toEqual([1, 'evaporation', 'Iteration 1, evaporation']);
    session.stepMicro();
    expect(at()).toEqual([2, '14 deposits to make', 'Iteration 1, the deposit']);
    session.stepMicro();
    expect(at()).toEqual([2, 'deposit 1 of 14', 'Iteration 1, deposit 1']);
    session.stepGeneration();
    expect(session.heading.title).toBe('Iteration 1 of 100');
    expect(session.heading.detail).toMatch(/^complete · best so far [\d,]+$/);
    expect(session.stageName('a3')).toBe('ant 3');
    expect(session.stageName('evaporate')).toBe('evaporation');
  });

  test('names the clamp when the bounds are on', () => {
    const { session } = aco({ setup: burma, params: { ...acoDefaults(burma).params, bounds: true }, seed: 1 });
    session.stepGeneration();
    expect(session.positionText).toBe('Iteration 1, the bounds');
    expect(session.heading.detail).toMatch(/^complete/);
    session.backMicro();
    expect(session.positionText).toBe('Iteration 1, deposit 14');
  });

  test("shows exactly the engine's run at the cursor", () => {
    const { session } = aco();
    const run = createRun(acoAlgorithm, { setup: burma, params: acoDefaults(burma).params, seed: 1 });
    session.stepGeneration();
    session.stepGeneration();
    run.forwardCycle();
    run.forwardCycle();
    expect(session.screen.so.tau).toEqual(run.snapshot(2).state.tau);
    session.stepStage();
    session.stepStage();
    run.forwardStage();
    run.forwardStage();
    expect(session.screen.so).toEqual(replayIteration(burma, run.view().before!, run.view().events));
    expect(session.screen.before).toEqual(run.snapshot(2).state);
    expect(session.screen.scale).toBe(iterationScale(burma, run.snapshot(2).state, run.events(3)));
    session.scrubGeneration(-1);
    expect(session.screen.cycle).toBe(2);
    expect(session.screen.so.tau).toEqual(run.snapshot(2).state.tau);
  });

  test('reports reaching the optimum when asked to stop there', () => {
    const circle = acoSetupOf('tsp', { instance: 'circle', n: 6, seed: 1 });
    const { session } = aco({ setup: circle, params: { ...acoDefaults(circle).params, stop: { generationLimit: 50, atOptimum: true } }, seed: 1 });
    session.runUntilStop();
    expect(session.status.stops).toEqual(['optimum']);
    expect(scrubModel(session.run, 1440, { start: session.startName, stage: session.stageName, short: session.words.short }).labels.length).toBeGreaterThan(0);
  });

  test('changes the rule at the next iteration, and the map only by starting again', () => {
    const { session } = aco();
    session.stepStage();
    session.setRule('ranked');
    expect(session.pending).toEqual(['rule']);
    expect(session.screen.params.rule).toBe('all');
    session.stepGeneration();
    session.stepGeneration();
    expect(session.screen.params.rule).toBe('ranked');
    const ulysses = acoSetupOf('tsp', { instance: 'ulysses16', n: 10, seed: 1 });
    session.requestSetup(ulysses);
    expect(session.resetNotice).toBe('Changing the map restarts the run from iteration 0 and discards the 2 recorded iterations (1–2).');
    session.confirmReset();
    expect(session.run.setup).toEqual(ulysses);
    // the map's own settings, keeping the rule
    expect(session.parameters).toEqual({ ...acoDefaults(ulysses).params, rule: 'ranked' });
  });

  test('switches to the grid, with its own settings and seed', () => {
    const { session } = aco();
    session.requestExample('tsp');
    expect(session.pendingReset).toBeUndefined();
    session.requestExample('grid');
    expect(session.resetNotice).toBe('Changing the example restarts the run from iteration 0. Nothing recorded will be lost.');
    session.confirmReset();
    expect(session.run.setup).toEqual(peaks);
    expect(session.parameters).toEqual(acoDefaults(peaks).params);
    expect(session.brand).toMatchObject({ chip: 'Grid', subtitle: 'Ants pick x, then y, from a grid of values' });
    expect(session.words.stageButton).toBe('Ant');
    session.stepStage();
    expect(session.positionText).toBe('Iteration 1, ant 1, choice 2');
    expect(session.heading.detail).toBe('ant 1 of 20 · y chosen');
    session.backMicro();
    expect(session.heading.detail).toBe('ant 1 of 20 · x chosen');
  });
});
