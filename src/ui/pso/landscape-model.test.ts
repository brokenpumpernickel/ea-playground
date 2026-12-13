import { describe, expect, test } from 'vitest';
import { psoAlgorithm, psoDefaults, psoSetupOf, replaySwarm, swarmStateOf, type PsoParams, type PsoSetup, type PsoState } from '../../engine';
import { createRun } from '../../run';
import { edgeArrow, swarmView } from './landscape-model';

const single: PsoSetup = { function: 'single-peak', particles: 3, velocities: 'uniform' };
const params = (over: Partial<PsoParams> = {}): PsoParams => ({ ...psoDefaults(single).params, ...over });

describe('where a particle outside the bounds is drawn', () => {
  test('at the nearest place on the frame, pointing at the particle, with how far out it is', () => {
    // bounds −5 … 5: (8, 0) is 3 to the right of the right wall
    expect(edgeArrow([8, 0], { lo: -5, hi: 5 })).toEqual({ at: [5, 0], angle: 0, distance: 3 });
    const corner = edgeArrow([-9, 9], { lo: -5, hi: 5 });
    expect(corner.at).toEqual([-5, 5]);
    expect(corner.angle).toBeCloseTo((3 * Math.PI) / 4, 12);
    expect(corner.distance).toBeCloseTo(Math.hypot(4, 4), 12);
    // beyond the top only: the place on the top wall straight below it
    expect(edgeArrow([1, 7], { lo: -5, hi: 5 })).toEqual({ at: [1, 5], angle: Math.PI / 2, distance: 2 });
  });
});

describe('the swarm on the landscape', () => {
  const start = (): PsoState => ({ ...swarmStateOf(single, [[0, 0], [2, -1], [-4, 4]], [[1, -1], [0, 0], [0.5, 0]]), p: [[1, 1], [2, -1], [-4, 4]] });

  test('every particle at its place, its velocity line, its personal best joined to it, and the best so far', () => {
    const before = start();
    const view = swarmView({ setup: single, params: params(), cycle: 0, so: replaySwarm(single, before, [], 'swarm'), focus: null }, () => before, false);
    expect(view.particles.map((p) => [p.at, p.tip, p.p, p.inside, p.focus])).toEqual([
      [[0, 0], [1, -1], [1, 1], true, false],
      [[2, -1], [2, -1], [2, -1], true, false],
      [[-4, 4], [-3.5, 4], [-4, 4], true, false],
    ]);
    expect(view.best).toEqual([2, -1]);
    expect(view.outside).toBe(0);
    // on the swarm no line is drawn to the best followed: everyone follows the same one
    expect(view.particles.every((p) => p.follows === null)).toBe(true);
    expect(view.sentence).toBe('Single peak, brighter for better, with 3 particles: each a dot with a line for its velocity and a ring for its personal best, joined to it. The best so far, f = 1, is at (2, −1).');
  });

  test('on the ring, a dashed line from each particle to the personal best it follows, unless it follows its own', () => {
    const before = start();
    const view = swarmView({ setup: single, params: params({ topology: 'ring' }), cycle: 0, so: replaySwarm(single, before, [], 'ring'), focus: null }, () => before, false);
    // particle 2 has the best personal best, and on a ring of three everyone neighbours it
    expect(view.particles.map((p) => p.follows)).toEqual([{ particle: 1, at: [2, -1] }, null, { particle: 1, at: [2, -1] }]);
    expect(view.sentence).toContain('A dashed line joins each particle to the personal best it follows.');
  });

  test('mid-iteration: the particles moved so far are at their new places, the one in focus is marked', () => {
    const setup = psoSetupOf('two-peaks');
    const run = createRun(psoAlgorithm, { setup, params: psoDefaults(setup).params, seed: 3 });
    run.forwardCycle();
    const before = run.snapshot(0).state;
    const events = run.events(1).slice(0, 4);
    const so = replaySwarm(setup, before, events, 'swarm');
    const view = swarmView({ setup, params: psoDefaults(setup).params, cycle: 1, so, focus: 3 }, (k) => run.snapshot(k).state, false);
    expect(view.particles.slice(0, 4).map((p) => p.at)).toEqual(events.map((e) => (e.kind === 'move' ? e.position : null)));
    expect(view.particles[4]!.at).toEqual(before.x[4]);
    expect(view.particles.filter((p) => p.focus).map((p) => p.index)).toEqual([3]);
  });

  test('a particle flying out is drawn on the edge, pointing where it is, and counted', () => {
    const before = swarmStateOf(single, [[4, 0], [0, 0]], [[3, 0], [0, 0]]);
    const step = psoAlgorithm.step(before, { ...single, particles: 2 }, params({ inertia: 1, c1: 0, c2: 0, boundary: 'fly' }), { next: () => 0.5 });
    const so = replaySwarm(single, before, step.events, 'swarm');
    const view = swarmView({ setup: single, params: params({ boundary: 'fly' }), cycle: 1, so, focus: null }, () => before, false);
    expect(view.particles[0]).toMatchObject({ at: [7, 0], inside: false, out: { at: [5, 0], angle: 0, distance: 2 } });
    expect(view.particles[1]!.out).toBeNull();
    expect(view.outside).toBe(1);
    expect(view.sentence).toContain('1 particle is outside the bounds and is not evaluated there; an arrowhead on the frame points to it.');
  });

  test('trails: the places at the end of the five iterations before, then now', () => {
    const setup = psoSetupOf('rastrigin');
    const run = createRun(psoAlgorithm, { setup, params: psoDefaults(setup).params, seed: 2 });
    for (let k = 0; k < 7; k++) run.forwardCycle();
    const state = (k: number) => run.snapshot(k).state;
    const so = replaySwarm(setup, state(6), run.events(7), 'swarm');
    const view = swarmView({ setup, params: psoDefaults(setup).params, cycle: 7, so, focus: null }, state, true);
    expect(view.particles[5]!.trail).toEqual([2, 3, 4, 5, 6].map((k) => state(k).x[5]).concat([state(7).x[5]!]));
    const early = swarmView({ setup, params: psoDefaults(setup).params, cycle: 2, so: replaySwarm(setup, state(1), run.events(2), 'swarm'), focus: null }, state, true);
    expect(early.particles[0]!.trail).toEqual([state(0).x[0], state(1).x[0], state(2).x[0]]);
    expect(swarmView({ setup, params: psoDefaults(setup).params, cycle: 7, so, focus: null }, state, false).particles[0]!.trail).toEqual([]);
  });

  test('says f where it is minimised', () => {
    const himmelblau: PsoSetup = { function: 'himmelblau', particles: 2, velocities: 'zero' };
    // f(1, 1) = 81 + 25 = 106, better than f(0, 0) = 170
    const before = swarmStateOf(himmelblau, [[1, 1], [0, 0]], [[0, 0], [0, 0]]);
    const view = swarmView({ setup: himmelblau, params: psoDefaults(himmelblau).params, cycle: 0, so: replaySwarm(himmelblau, before, [], 'swarm'), focus: null }, () => before, false);
    expect(view.sentence).toContain('Himmelblau (minimised: fitness = −f), brighter for better');
    expect(view.sentence).toContain('The best so far, f = 106, is at (1, 1).');
  });
});
