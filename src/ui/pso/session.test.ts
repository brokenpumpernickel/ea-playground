import { describe, expect, test } from 'vitest';
import { followsOf, psoAlgorithm, psoDefaults, psoSetupOf, replaySwarm } from '../../engine';
import { createRun } from '../../run';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { createAcoSession } from '../aco/session.svelte';
import { createAnnealSession } from '../anneal/session.svelte';
import { createCgpSession } from '../cgp/session.svelte';
import { menuEntries } from '../menu';
import { problemIds } from '../problems';
import { createSession } from '../session.svelte';
import type { SessionStart } from '../session-start';
import { createPsoSession } from './session.svelte';

const peaks = psoSetupOf('two-peaks');
/** The session the menu opens, unless given a configuration. */
const pso = (config?: Parameters<typeof createPsoSession>[0]['config']) => {
  const switches: SessionStart[] = [];
  const session = createPsoSession({ scheduler: createFakeScheduler(), drawSeed: () => 777, onSwitch: (start) => switches.push(start), ...(config ? { config } : {}) });
  return { session, switches };
};

describe('the menu', () => {
  test('lists particle swarm optimisation last', () => {
    expect(menuEntries.map((e) => e.id)).toEqual([...problemIds(), 'cgp', 'anneal', 'aco', 'pso']);
    expect(menuEntries.at(-1)!.name).toBe('Particle swarm optimisation');
  });

  test('the other algorithms can leave for it, after asking', () => {
    for (const make of [createSession, createCgpSession, createAnnealSession, createAcoSession]) {
      const switches: SessionStart[] = [];
      const session = make({ scheduler: createFakeScheduler(), onSwitch: (start: SessionStart) => switches.push(start) });
      session.requestProblemSwitch('pso');
      expect(session.resetNotice).toMatch(/^Switching to the problem Particle swarm optimisation restarts the run from (generation|block|iteration) 0\. Nothing recorded will be lost\.$/);
      session.confirmReset();
      expect(switches).toEqual([{ algorithm: 'pso' }]);
    }
  });

  test('and it can leave for them, saying iterations', () => {
    const { session, switches } = pso();
    session.stepGeneration();
    session.requestProblemSwitch('goldberg');
    expect(session.resetNotice).toBe('Switching to the problem Goldberg x² restarts the run from iteration 0 and discards the 1 recorded iteration (1).');
    session.confirmReset();
    expect(switches[0]).toMatchObject({ algorithm: 'ga', config: { problem: 'goldberg' } });
    session.requestProblemSwitch('aco');
    session.confirmReset();
    expect(switches[1]).toEqual({ algorithm: 'aco' });
    session.requestProblemSwitch('pso');
    expect(session.pendingReset).toBeUndefined();
  });
});

describe('the swarm session', () => {
  test('opens on two peaks with the constriction settings, and names itself', () => {
    const { session } = pso();
    expect(session.run.setup).toEqual(peaks);
    expect(session.seed).toBe(1);
    expect(session.parameters).toEqual(psoDefaults(peaks).params);
    expect(session.brand).toEqual({ id: 'pso', name: 'Particle swarm optimisation', logo: 'vᵢ', subtitle: 'Two peaks · 20 particles · swarm · walls absorb' });
    expect(session.words).toMatchObject({ cycle: 'iteration', cycles: 'iterations', short: 'it', microButton: 'Step', stageButton: 'Stage', cycleButton: 'Iteration', limit: 'iteration limit' });
    expect(session.stages.map(([, label]) => label)).toEqual(['Move', 'Evaluate', 'Share']);
    expect(session.heading).toEqual({ title: 'Iteration 0 of 100', detail: 'the swarm placed' });
    expect(session.positionText).toBe('Iteration 0, the swarm placed');
    expect(session.screen.cycle).toBe(0);
  });

  test('steps through an iteration: each particle moves, each is evaluated, then the share', () => {
    const { session } = pso();
    const at = () => [session.ribbonAt, session.heading.detail, session.positionText];
    session.stepMicro();
    expect(at()).toEqual([0, 'every particle about to move', 'Iteration 1, before the moves']);
    expect(session.screen.focus).toBeNull();
    session.stepMicro();
    expect(at()).toEqual([0, 'moving · particle 1 of 20', 'Iteration 1, particle 1 moves']);
    expect(session.screen.focus).toBe(0);
    session.stepMicro();
    expect(at()).toEqual([0, 'moving · particle 2 of 20', 'Iteration 1, particle 2 moves']);
    session.stepStage();
    expect(at()).toEqual([0, 'moving · particle 20 of 20', 'Iteration 1, particle 20 moves']);
    session.stepMicro();
    expect(at()).toEqual([1, 'every particle moved, none evaluated yet', 'Iteration 1, before the evaluations']);
    expect(session.screen.so.f.every((f) => f === null)).toBe(true);
    session.stepMicro();
    expect(at()).toEqual([1, 'evaluating · particle 1 of 20', 'Iteration 1, particle 1 evaluated']);
    session.stepStage();
    session.stepMicro();
    // the share is one act and the last of the iteration
    expect(at()).toEqual([2, expect.stringMatching(/^complete · best so far f = /), 'Iteration 1, the share']);
    expect(session.screen.focus).toBeNull();
    session.stepGeneration();
    expect(session.heading.title).toBe('Iteration 2 of 100');
    expect(session.heading.detail).toMatch(/^complete · best so far f = [\d.]+$/);
    expect(session.stageName('move')).toBe('the move');
    expect(session.stageName('evaluate')).toBe('the evaluation');
    expect(session.stageName('share')).toBe('the share');
  });

  test('says f, not the fitness, for a minimised function', () => {
    const himmelblau = psoSetupOf('himmelblau');
    const { session } = pso({ setup: himmelblau, params: psoDefaults(himmelblau).params, seed: 1 });
    session.stepGeneration();
    const run = createRun(psoAlgorithm, { setup: himmelblau, params: psoDefaults(himmelblau).params, seed: 1 });
    run.forwardCycle();
    const f = -run.snapshot(1).state.best.fitness;
    expect(session.heading.detail).toBe(`complete · best so far f = ${Number(f.toPrecision(3))}`);
  });

  test("shows exactly the engine's swarm at the cursor", () => {
    const { session } = pso();
    const run = createRun(psoAlgorithm, { setup: peaks, params: psoDefaults(peaks).params, seed: 1 });
    session.stepGeneration();
    session.stepGeneration();
    run.forwardCycle();
    run.forwardCycle();
    expect(session.screen.so.x).toEqual(run.snapshot(2).state.x);
    // the move entered, then seven particles moved
    for (let k = 0; k < 8; k++) session.stepMicro();
    run.forwardCycle();
    const so = replaySwarm(peaks, run.snapshot(2).state, run.events(3).slice(0, 7), 'swarm');
    expect(session.screen.so).toEqual(so);
    expect(session.screen.focus).toBe(6);
    expect(session.screen.before).toEqual(run.snapshot(2).state);
    expect(session.screen.after).toEqual(run.snapshot(3).state);
  });

  test('shows the followers of the topology the iteration on show used', () => {
    const { session } = pso();
    session.stepGeneration();
    session.setParameters({ ...session.parameters, topology: 'ring' });
    expect(session.pending).toEqual(['topology']);
    session.stepMicro();
    expect(session.pending).toEqual([]);
    expect(session.screen.params.topology).toBe('ring');
    expect(session.screen.so.follows).toEqual(followsOf(session.screen.before.pf, 'ring'));
    // back in iteration 1, made on the swarm, every particle follows the swarm best
    session.stepGeneration();
    session.scrubTo({ cycle: 1, stage: 0, micro: 3 });
    expect(session.screen.params.topology).toBe('swarm');
    expect(session.screen.so.follows).toEqual(followsOf(session.screen.before.pf, 'swarm'));
    expect(new Set(session.screen.so.follows).size).toBe(1);
  });

  test('stops within ε when asked, and says so', () => {
    const single = psoSetupOf('single-peak');
    const params = psoDefaults(single).params;
    const { session } = pso({ setup: single, params: { ...params, stop: { ...params.stop, atOptimum: true } }, seed: 1 });
    session.runUntilStop();
    expect(session.status.stops).toEqual(['optimum']);
    expect(session.lastCycle).toBeLessThan(20);
  });

  test('changing the function, the particles or the velocities needs a reset; another function brings its own ε', () => {
    const { session } = pso();
    session.stepGeneration();
    session.requestSetup({ ...peaks, particles: 30 });
    expect(session.resetNotice).toBe('Changing the number of particles restarts the run from iteration 0 and discards the 1 recorded iteration (1).');
    session.cancelReset();
    session.setParameters({ ...session.parameters, c1: 2 });
    session.requestSetup({ ...peaks, function: 'rastrigin', velocities: 'zero' });
    expect(session.resetNotice).toMatch(/^Changing the function and the starting velocities restarts/);
    session.confirmReset();
    expect(session.run.setup).toEqual({ ...peaks, function: 'rastrigin', velocities: 'zero' });
    expect(session.parameters.c1).toBe(2);
    expect(session.parameters.stop.epsilon).toBe(psoDefaults(psoSetupOf('rastrigin')).params.stop.epsilon);
  });

  test('a share link carries the setup, the parameters as set and the seed', () => {
    const { session } = pso();
    session.setParameters({ ...session.parameters, topology: 'ring' });
    expect(session.shareConfig).toEqual({ v: 1, problem: 'pso', setup: peaks, params: { ...psoDefaults(peaks).params, topology: 'ring' }, seed: 1 });
  });
});
