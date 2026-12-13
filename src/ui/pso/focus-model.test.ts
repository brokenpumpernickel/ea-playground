import { describe, expect, test } from 'vitest';
import { psoAlgorithm, psoDefaults, psoSetupOf, replaySwarm, swarmStateOf, type PsoMoveEvent, type PsoParams, type PsoSetup } from '../../engine';
import { createRun } from '../../run';
import { focusAt, focusBox, followersFocus, frameFor, moveFocus, scaleBar } from './focus-model';

const single: PsoSetup = { function: 'single-peak', particles: 2, velocities: 'uniform' };
const params = (over: Partial<PsoParams> = {}): PsoParams => ({ ...psoDefaults(single).params, ...over });
const moveOf = (x: [number, number][], v: [number, number][], p: Partial<PsoParams>, draws: number[]): PsoMoveEvent => {
  let k = 0;
  const step = psoAlgorithm.step(swarmStateOf(single, x, v), { ...single, particles: x.length }, params(p), { next: () => draws[k++ % draws.length]! });
  return step.events[0] as PsoMoveEvent;
};
const inside = ([px, py]: readonly [number, number]) => px >= focusBox.margin - 1e-9 && px <= focusBox.width - focusBox.margin + 1e-9 && py >= focusBox.margin - 1e-9 && py <= focusBox.height - focusBox.margin + 1e-9;

describe('the frame and the scale bar', () => {
  test('fits every point, at one scale both ways', () => {
    const frame = frameFor([[0, 0], [2, 1], [-1, 0.5]]);
    expect(frame.scale).toBeCloseTo((focusBox.width - 2 * focusBox.margin) / 3, 12);
    expect(frame.at([0, 0])[1] - frame.at([0, 1])[1]).toBeCloseTo(frame.scale, 12);
    for (const p of [[0, 0], [2, 1], [-1, 0.5]] as const) expect(inside(frame.at(p))).toBe(true);
  });
  test('the bar is 1, 2 or 5 × 10ᵏ, at most 120 pixels', () => {
    expect(scaleBar(100)).toEqual({ unit: 1, pixels: 100, text: '1' });
    expect(scaleBar(30)).toEqual({ unit: 2, pixels: 60, text: '2' });
    expect(scaleBar(1000).unit).toBe(0.1);
    expect(scaleBar(23).unit).toBe(5);
  });
});

describe('a move', () => {
  test("the parts head to tail from x end at the engine's sum, and the new velocity from x at the new v", () => {
    // x (0, 0), v (1, −1), p (0, 0) is x itself, g = particle 2 at the peak (2, −1):
    // w·v = (0.5, −0.5), social = 1 · (0.5, 0.5) · (2, −1) = (1, −0.5), new v = (1.5, −1)
    const m = moveOf([[0, 0], [2, -1]], [[1, -1], [0, 0]], { inertia: 0.5, c1: 2, c2: 1 }, [0.5, 0.25, 0.5, 0.5]);
    const focus = moveFocus(single, m);
    expect(focus.arrows.map((a) => a.part)).toEqual(['inertia', 'social', 'velocity']);
    expect(focus.arrows[0]!.to).toEqual([0.5, -0.5]);
    expect(focus.arrows[1]!.from).toEqual([0.5, -0.5]);
    expect(focus.arrows[1]!.to).toEqual([m.x[0] + m.raw[0], m.x[1] + m.raw[1]]);
    expect(focus.arrows[2]!.to).toEqual([m.x[0] + m.velocity[0], m.x[1] + m.velocity[1]]);
    expect(focus.arrows.map((a) => a.text)).toEqual(['w·v 0.707', 'social 1.12', 'new v 1.8']);
    expect(focus.pAtX).toBe(true);
    expect(focus.follows).toBe(1);
    expect(focus.unlimited).toBeNull();
    for (const point of [focus.x, focus.p, focus.g, focus.landed, focus.position, ...focus.arrows.flatMap((a) => [a.from, a.to])]) expect(inside(focus.frame.at(point))).toBe(true);
  });

  test('the speed limit: the sum without it is marked', () => {
    const m = moveOf([[0, 0], [-4, -4]], [[3, 0], [0, 0]], { inertia: 1, c1: 0, c2: 0, vmax: 0.2 }, [0.5]);
    const focus = moveFocus(single, m);
    expect(focus.unlimited).toEqual([3, 0]);
    expect(focus.arrows.at(-1)!.to).toEqual([2, 0]);
  });

  test('a wall: where it landed and where it was put, with the wall in view', () => {
    const m = moveOf([[4, 0], [-4, -4]], [[3, 0], [0, 0]], { inertia: 1, c1: 0, c2: 0 }, [0.5]);
    const focus = moveFocus(single, m);
    expect(focus.walled).toBe(true);
    expect(focus.landed).toEqual([7, 0]);
    expect(focus.position).toEqual([5, 0]);
    expect(focus.walls).toContainEqual({ axis: 'x', value: 5 });
    expect(inside(focus.frame.at(focus.landed))).toBe(true);
  });
});

describe('who follows whom', () => {
  test('round a circle from the top, clockwise; the followed are leads; changes in the share are marked', () => {
    const focus = followersFocus([1, 1, 3, 3], [1, 1, 1, 3], [100, 100], 50);
    expect(focus.nodes.map((n) => n.at.map((v) => Math.round(v)))).toEqual([[100, 50], [150, 100], [100, 150], [50, 100]]);
    expect(focus.nodes.map((n) => n.lead)).toEqual([false, true, false, true]);
    expect(focus.nodes.map((n) => n.changed)).toEqual([false, false, true, false]);
    expect(focus.leads).toBe(2);
    expect(focus.changes).toBe(1);
    expect(followersFocus([0, 0], null).changes).toBeNull();
  });
});

describe('what the panel shows at the cursor', () => {
  const setup = psoSetupOf('two-peaks');
  const run = createRun(psoAlgorithm, { setup, params: psoDefaults(setup).params, seed: 2 });
  run.forwardCycle();
  run.forwardCycle();
  const before = run.snapshot(1).state;
  const events = run.events(2);
  const at = (stage: string, focus: number | null, upTo: number) => focusAt({ setup, stage, focus, events, so: replaySwarm(setup, before, events.slice(0, upTo), 'swarm') });

  test('a move, then an evaluation, by the particle in focus; the followers otherwise', () => {
    expect(at('move', 4, 5)).toMatchObject({ kind: 'move', particle: 4 });
    const evaluation = at('evaluate', 4, 25);
    expect(evaluation).toMatchObject({ kind: 'evaluate', particle: 4, from: before.x[4], to: run.snapshot(2).state.x[4] });
    expect(at('move', null, 0)).toMatchObject({ kind: 'followers', changes: null });
    expect(at('evaluate', null, 20)).toMatchObject({ kind: 'followers', changes: null });
    const share = at('share', null, events.length);
    expect(share).toMatchObject({ kind: 'followers' });
    expect(share.kind === 'followers' && share.changes).not.toBeNull();
  });

  test('an evaluation that moves the personal best, and one that keeps it', () => {
    const evaluations = events.filter((e) => e.kind === 'evaluate');
    const kept = evaluations.find((e) => e.kind === 'evaluate' && !e.improved)!;
    const moved = evaluations.find((e) => e.kind === 'evaluate' && e.improved)!;
    expect(at('evaluate', moved.kind === 'evaluate' ? moved.particle : 0, 40)).toMatchObject({ improved: true, outside: false });
    expect(at('evaluate', kept.kind === 'evaluate' ? kept.particle : 0, 40)).toMatchObject({ improved: false });
  });
});
