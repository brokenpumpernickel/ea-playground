import { describe, expect, test } from 'vitest';
import { psoAlgorithm, psoDefaults, replaySwarm, swarmStateOf, type PsoParams, type PsoSetup, type PsoState } from '../../engine';
import { stepView, type StepShown } from './step-model';

const single: PsoSetup = { function: 'single-peak', particles: 2, velocities: 'uniform' };
const params = (over: Partial<PsoParams> = {}): PsoParams => ({ ...psoDefaults(single).params, ...over });
/** One iteration from these places and velocities, with the draws given. */
const iterate = (setup: PsoSetup, x: [number, number][], v: [number, number][], p: PsoParams, draws: number[], bests?: [number, number][]) => {
  const placed = swarmStateOf(setup, bests ?? x, v);
  // with bests given, the particles are at x and their personal bests elsewhere
  const before: PsoState = bests ? { ...placed, x } : placed;
  let k = 0;
  const step = psoAlgorithm.step(before, { ...setup, particles: x.length }, p, { next: () => draws[k++ % draws.length]! });
  const at = (stage: string, focus: number | null, upTo = step.events.length): StepShown => ({
    setup: { ...setup, particles: x.length },
    params: p,
    cycle: 1,
    stage,
    focus,
    before,
    so: replaySwarm(setup, before, step.events.slice(0, upTo), p.topology),
    events: step.events,
  });
  return { before, step, at };
};

describe('the start', () => {
  test('says how the swarm is placed and which best everyone follows', () => {
    const before: PsoState = swarmStateOf(single, [[0, 0], [2, -1]], [[0, 0], [0, 0]]);
    const view = stepView({ setup: single, params: params({ fall: true, inertia: 0.9 }), cycle: 0, stage: 'setup', focus: null, before, so: replaySwarm(single, before, [], 'swarm'), events: [] });
    expect(view).toMatchObject({ kind: 'start', title: 'Before the first iteration', note: '2 particles' });
    expect(view.kind === 'start' && view.formula).toBe('v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x) · x ← x + v · w = 0.9 falling to 0.4, c₁ = 1.5, c₂ = 1.5');
    expect(view.kind === 'start' && view.lines[1]).toBe('Each is evaluated; where it starts is its first personal best. The best of them, particle 2 with f = 1, is the swarm best everyone will follow.');
  });
});

describe('a move', () => {
  test('every number is the engine’s, hand-worked: x (0, 0), v (1, −1), g the peak (2, −1)', () => {
    // w·v = (0.5, −0.5); cognitive 0 (p = x); social = 1 · (0.5, 0.25) · (2, −1) = (1, −0.25); new v (1.5, −0.75)
    const { at } = iterate(single, [[0, 0], [2, -1]], [[1, -1], [0, 0]], params({ inertia: 0.5, c1: 2, c2: 1 }), [0.1, 0.2, 0.5, 0.25]);
    const view = stepView(at('move', 0, 1));
    expect(view.kind).toBe('move');
    if (view.kind !== 'move') return;
    expect(view.title).toBe('Particle 1 moves');
    expect(view.note).toBe("1 of 2 · it follows particle 2's best");
    expect(view.formula).toBe('v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x) · x ← x + v · w = 0.5, c₁ = 2, c₂ = 1');
    expect(view.rows.map((r) => [r.name, r.x, r.y])).toEqual([
      ['position x', '0', '0'],
      ['velocity v', '1', '−1'],
      ['personal best p', '0', '0'],
      ["g: particle 2's p", '2', '−1'],
      ['r₁ (drawn now)', '0.1', '0.2'],
      ['r₂ (drawn now)', '0.5', '0.25'],
      ['inertia w·v', '0.5', '−0.5'],
      ['cognitive c₁·r₁·(p − x)', '0', '0'],
      ['social c₂·r₂·(g − x)', '1', '−0.25'],
      ['new v', '1.5', '−0.75'],
      ['new x = x + v', '1.5', '−0.75'],
    ]);
    expect(view.rows.find((r) => r.now)?.name).toBe('new v');
    expect(view.events).toEqual([]);
    // p = x, so there is no cognitive pull to aim
    expect(view.r1).toBeNull();
    expect(view.outcome).toBe('Particle 1 goes from (0, 0) to (1.5, −0.75): a step of 1.68.');
  });

  test('says when it follows its own best', () => {
    const { at } = iterate(single, [[2, -1], [0, 0]], [[0, 0], [0, 0]], params(), [0.5]);
    const view = stepView(at('move', 0, 1));
    expect(view.kind === 'move' && view.note).toBe('1 of 2 · it follows its own best');
    expect(view.kind === 'move' && view.rows[3]!.name).toBe('g: its own p');
    expect(view.kind === 'move' && view.r1).toBeNull();
  });

  test('each wall and limit that acts, in words', () => {
    const absorb = stepView(iterate(single, [[4, 0], [-4, -4]], [[3, 0], [0, 0]], params({ inertia: 1, c1: 0, c2: 0 }), [0.5]).at('move', 0, 1));
    expect(absorb.kind === 'move' && absorb.events).toEqual(['x would be 7, past the wall at 5: absorbed. It stops at the wall and vx becomes 0.']);
    expect(absorb.kind === 'move' && absorb.rows.slice(-2)).toEqual([
      { name: 'new x = x + v', x: '7', y: '0' },
      { name: 'after the walls', x: '5', y: '0' },
    ]);
    const reflect = stepView(iterate(single, [[4, -4], [-4, -4]], [[3, -12], [0, 0]], params({ inertia: 1, c1: 0, c2: 0, boundary: 'reflect' }), [0.5]).at('move', 0, 1));
    expect(reflect.kind === 'move' && reflect.events).toEqual([
      'x would be 7, past the wall at 5: reflected to 3, and vx reverses.',
      'y would be −16, past the wall at −5: reflected to 5 (so far out that it stops at the far wall), and vy reverses.',
    ]);
    const limit = stepView(iterate(single, [[0, 0], [-4, -4]], [[3, 0], [0, 0]], params({ inertia: 1, c1: 0, c2: 0, vmax: 0.2 }), [0.5]).at('move', 0, 1));
    expect(limit.kind === 'move' && limit.events).toEqual(['The speed limit cut vx from 3 to 2 (vmax = 2).']);
    expect(limit.kind === 'move' && limit.rows.find((r) => r.now)).toEqual({ name: 'new v', x: '2', y: '0', now: true });
    const fly = stepView(iterate(single, [[4, 0], [-4, -4]], [[3, 0], [0, 0]], params({ inertia: 1, c1: 0, c2: 0, boundary: 'fly' }), [0.5]).at('move', 0, 1));
    expect(fly.kind === 'move' && fly.events).toEqual(['It is now outside the bounds and flies on: it will not be evaluated there.']);
  });
});

describe('an evaluation', () => {
  test('better: the personal best moves', () => {
    // particle 1 moves from (0, 0) towards the peak; f there is higher than at (0, 0)
    const { at, step } = iterate(single, [[0, 0], [2, -1]], [[1, -0.5], [0, 0]], params({ inertia: 1, c1: 0, c2: 0 }), [0.5]);
    const view = stepView(at('evaluate', 0, 3));
    const e = step.events[2]!;
    expect(e.kind === 'evaluate' && e.improved).toBe(true);
    expect(view).toMatchObject({ kind: 'evaluate', title: 'Particle 1: evaluated', note: '1 of 2', improved: true });
    if (view.kind !== 'evaluate' || e.kind !== 'evaluate') return;
    expect(view.rows).toEqual([
      { name: 'now', place: '(1, −0.5)', fitness: `f = ${Number(e.fitness!.toPrecision(3))}` },
      { name: 'personal best', place: '(0, 0)', fitness: `f = ${Number(e.best.fitness.toPrecision(3))}` },
    ]);
    expect(view.outcome).toBe(`Better: fitness ${Number(e.fitness!.toPrecision(3))} > ${Number(e.best.fitness.toPrecision(3))}. Its personal best moves here.`);
    expect(view.rule).toBe('A personal best moves only to a strictly better place.');
  });

  test('says when r₁ differs between x and y and there is a pull towards p', () => {
    const { at } = iterate(single, [[0, 0], [2, -1]], [[0, 0], [0, 0]], params(), [0.1, 0.2, 0.5, 0.25]);
    const second = stepView(at('move', 1, 2));
    expect(second.kind === 'move' && second.r1).toBeNull();
    const pulled = iterate(single, [[0, 0], [2, -1]], [[0, 0], [0, 0]], params(), [0.1, 0.2, 0.5, 0.25], [[1, 1], [2, -1]]);
    const view = stepView(pulled.at('move', 0, 1));
    expect(view.kind === 'move' && view.r1).toBe('r₁ is drawn separately for x and for y (0.100 and 0.200), so the cognitive pull is not aimed straight at p.');
  });

  test('equal is not better; outside is not evaluated; f where it is minimised', () => {
    const still = stepView(iterate(single, [[0, 0], [2, -1]], [[0, 0], [0, 0]], params({ c1: 0, c2: 0 }), [0.5]).at('evaluate', 0, 3));
    expect(still.kind === 'evaluate' && still.outcome).toMatch(/^Not better \(fitness ([\d.]+) ≤ \1\): the personal best stays\.$/);
    const out = stepView(iterate(single, [[4, 0], [2, -1]], [[3, 0], [0, 0]], params({ inertia: 1, c1: 0, c2: 0, boundary: 'fly' }), [0.5]).at('evaluate', 0, 3));
    expect(out.kind === 'evaluate' && out.rows[0]!.fitness).toBe('outside: not evaluated');
    expect(out.kind === 'evaluate' && out.outcome).toBe('Outside the bounds: not evaluated, so the personal best stays.');
    const himmelblau: PsoSetup = { function: 'himmelblau', particles: 2, velocities: 'zero' };
    const min = stepView(iterate(himmelblau, [[0, 0], [3, 2]], [[0, 0], [0, 0]], params({ c1: 0, c2: 0 }), [0.5]).at('evaluate', 0, 3));
    expect(min.kind === 'evaluate' && min.rows[0]!.fitness).toBe('f = 170 (fitness −170)');
    expect(min.kind === 'evaluate' && min.rule).toBe('A personal best moves only to a strictly better place. f is minimised, so fitness = −f: higher is better.');
  });
});

describe('the share', () => {
  test('in the swarm: the swarm best, and whose it was', () => {
    // particle 2 at (−4, −4) has the better start; particle 1 flies onto the peak and becomes the swarm best
    const { at } = iterate(single, [[1, -1], [-4, -4]], [[1, 0], [0, 0]], params({ inertia: 1, c1: 0, c2: 0 }), [0.5]);
    const view = stepView(at('share', null));
    expect(view.kind).toBe('share');
    if (view.kind !== 'share') return;
    expect(view.lines).toEqual(['Each particle now follows the best personal best in the whole swarm; a tie goes to the lowest-numbered.', "The swarm best is particle 1's, f = 1."]);
    expect(view.outcome).toBe('A new best so far: f = 1 at (2, −1), particle 1.');
  });

  test('on the ring: who changes whom they follow; the best so far kept', () => {
    // four still particles on a ring: nothing moves, nothing changes
    const { at } = iterate(single, [[2, -1], [0, 0], [-4, 4], [4, 4]], [[0, 0], [0, 0], [0, 0], [0, 0]], params({ c1: 0, c2: 0, topology: 'ring' }), [0.5]);
    const view = stepView(at('share', null));
    expect(view).toMatchObject({ kind: 'share', note: 'ring', changes: [], improved: false, outcome: 'The best so far stays f = 1, from the start.' });
    expect(view.kind === 'share' && view.lines[1]).toBe('No particle changes whom it follows.');
    // distances² to the peak (2, −1): 45, 61, 29, 13, so particles 1, 2, 3, 4 follow 4, 3, 4, 4 (by number);
    // particle 2 jumps onto the peak, and particles 1, 2 and 3 (its neighbours and itself) now follow it
    const moved = iterate(single, [[-4, -4], [-4, 4], [4, 4], [4, -4]], [[0, 0], [6, -5], [0, 0], [0, 0]], params({ inertia: 1, c1: 0, c2: 0, topology: 'ring' }), [0.5]);
    const changed = stepView(moved.at('share', null));
    expect(changed.kind === 'share' && changed.changes).toEqual([
      { particle: 0, was: 3, now: 1 },
      { particle: 1, was: 2, now: 1 },
      { particle: 2, was: 3, now: 1 },
    ]);
    expect(changed.kind === 'share' && changed.outcome).toBe('A new best so far: f = 1 at (2, −1), particle 2.');
  });
});

describe('entering a stage', () => {
  test('the moves read the bests as they stood; after the moves, none is evaluated yet', () => {
    const { at } = iterate(single, [[0, 0], [2, -1]], [[0, 0], [0, 0]], params(), [0.5]);
    expect(stepView(at('move', null, 0))).toMatchObject({ kind: 'moves', title: 'Iteration 1: the moves', note: '2 particles' });
    expect(stepView(at('evaluate', null, 2))).toMatchObject({ kind: 'moved', title: 'Every particle has moved', note: 'none evaluated yet' });
  });

  test('w is this iteration’s when it falls: 0.9 to 0.4 over 5 iterations is 0.65 in the third', () => {
    const falling = params({ fall: true, inertia: 0.9, inertiaEnd: 0.4, stop: { ...params().stop, generationLimit: 5 } });
    const { at } = iterate(single, [[0, 0], [2, -1]], [[0, 0], [0, 0]], falling, [0.5]);
    const view = stepView({ ...at('move', null, 0), cycle: 3 });
    expect(view.kind === 'moves' && view.formula).toBe('v ← w·v + c₁·r₁·(p − x) + c₂·r₂·(g − x) · x ← x + v · w = 0.65, c₁ = 1.5, c₂ = 1.5');
  });
});
