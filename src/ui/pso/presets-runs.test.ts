import { describe, expect, test } from 'vitest';
import { presets, type PsoPreset } from './presets';
import { fOf, median, mentions, minimaHeld, narrowFoundAt, onNarrowHill, particlesOnMinimum, play, plays, sig3, usual } from './presets-support';

const preset = (id: string): PsoPreset => presets.find((p) => p.id === id)!;
const count = <T>(runs: readonly T[], ok: (run: T) => boolean) => runs.filter(ok).length;
const narrowRuns = (runs: ReturnType<typeof plays>) => count(runs, (r) => onNarrowHill(r.at(-1)!));

describe('two peaks', () => {
  test('the standard swarm settles on the broad hill; 5 of 20 find the narrow one', () => {
    const p = preset('01-peaks-swarm');
    const end = play(p).at(-1)!;
    expect([sig3(end.best.fitness), end.spread.toFixed(3)]).toEqual(['0.6', '0.001']);
    expect(narrowRuns(plays(p))).toBe(5);
    mentions(p.lookFor, ['f = 0.6, on the broad hill', 'the spread falls to 0.001', 'Only 5 of seeds 1 to 20']);
  }, 120000);

  test('the ring finds the narrow hill at iteration 7; 9 of 20, and it gathers more slowly', () => {
    const p = preset('02-peaks-ring');
    expect(narrowFoundAt(play(p))).toBe(7);
    const ring = plays(p);
    const swarm = plays(usual('two-peaks'));
    expect([narrowRuns(ring), narrowRuns(swarm)]).toEqual([9, 5]);
    expect([median(ring.map((r) => r[30]!.spread)).toFixed(2), median(swarm.map((r) => r[30]!.spread)).toFixed(2)]).toEqual(['0.44', '0.35']);
    mentions(p.lookFor, ['In seed 3 the ring finds the narrow hill at iteration 7', '9 of seeds 1 to 20 find it, against 5', 'the spread is 0.44 at iteration 30, against 0.35']);
  }, 120000);

  test('w = 1 flying out explodes; walls and a speed limit hold it in without settling it', () => {
    const p = preset('03-peaks-w1-fly');
    const states = play(p);
    expect([states[12]!.outside, states.at(-1)!.outside, sig3(states.at(-1)!.spread)]).toEqual([11, 20, '2070']);
    const spreadAtEnd = (change: object) => median(plays(usual('two-peaks', change)).map((r) => r.at(-1)!.spread));
    expect([spreadAtEnd({ inertia: 1 }).toFixed(2), spreadAtEnd({ inertia: 1, vmax: 0.2 }).toFixed(2), spreadAtEnd({}).toFixed(3)]).toEqual(['2.85', '1.56', '0.002']);
    mentions(p.lookFor, ['11 particles are outside the bounds at iteration 12', 'all 20 are, and the spread is 2070', 'the spread ends at 2.85', 'speed limit of 0.2 at 1.56', 'against 0.002 with w = 0.7298']);
  }, 120000);

  test('w falling with c = 2 finds the narrow hill at iteration 68; 8 of 20, against 5 with the usual c', () => {
    const p = preset('04-peaks-falling-w');
    expect(narrowFoundAt(play(p))).toBe(68);
    const runs = plays(p);
    expect(narrowRuns(runs)).toBe(8);
    expect(narrowRuns(plays(usual('two-peaks', { inertia: 0.9, inertiaEnd: 0.4, fall: true })))).toBe(5);
    const found = runs.filter((r) => onNarrowHill(r.at(-1)!));
    expect(Math.min(...found.map((r) => r.at(-1)!.spread)).toFixed(2)).toBe('2.11');
    mentions(p.lookFor, ['In seed 7 the swarm finds the narrow hill at iteration 68', '8 of seeds 1 to 20 find it', 'c₁ = c₂ = 1.49618 the fall gains nothing, 5 of 20', 'each of the 8 ends with a spread of 2.11 or more']);
  }, 120000);
});

describe('Himmelblau', () => {
  test('cognitive only: lone searchers stall', () => {
    const p = preset('05-himmelblau-cognitive');
    const end = play(p).at(-1)!;
    expect([particlesOnMinimum('himmelblau', end), median(end.pf.map((q) => fOf('himmelblau', q))).toFixed(1)]).toEqual([3, '11.5']);
    expect(median(plays(p).map((r) => particlesOnMinimum('himmelblau', r.at(-1)!)))).toBe(3);
    expect(median(plays(usual('himmelblau')).map((r) => particlesOnMinimum('himmelblau', r.at(-1)!)))).toBe(19.5);
    mentions(p.lookFor, ['only 3 of the 20 personal bests end on a minimum', 'the middle one is at f = 11.5', 'it is 3 too, against 19.5 with the swarm']);
  }, 120000);

  test('the ring holds all four minima; the swarm gathers on one', () => {
    const p = preset('06-himmelblau-ring');
    const states = play(p);
    expect([minimaHeld('himmelblau', states[20]!), minimaHeld('himmelblau', states.at(-1)!)]).toEqual([4, 4]);
    expect(median(plays(p).map((r) => minimaHeld('himmelblau', r.at(-1)!)))).toBe(3);
    expect(count(plays(usual('himmelblau')), (r) => minimaHeld('himmelblau', r.at(-1)!) === 1)).toBe(18);
    mentions(p.lookFor, ['all four minima at iteration 20, and still at the end', 'the ring ends holding 3', 'just one in 18 of the 20']);
  }, 120000);
});

describe('Rastrigin', () => {
  test('social only stops in a hollow; 7 of 20 do', () => {
    const p = preset('07-rastrigin-social');
    const best = play(p).at(-1)!.best;
    // x is 0 to three decimals (0.000008)
    expect([Math.abs(best.position[0]) < 0.0005, sig3(best.position[1]), sig3(fOf('rastrigin', best.fitness))]).toEqual([true, '−0.995', '0.995']);
    expect(count(plays(p), (r) => sig3(fOf('rastrigin', r.at(-1)!.best.fitness)) === '0.995')).toBe(7);
    mentions(p.lookFor, ['the hollow at (0, −0.995), f = 0.995', '7 of seeds 1 to 20 stop at f = 0.995']);
  }, 120000);

  test('the standard swarm reaches the centre in every seed', () => {
    const p = preset('08-rastrigin-swarm');
    const runs = plays(p);
    const at = runs.map((r) => r.findIndex((s) => fOf('rastrigin', s.best.fitness) < 0.01));
    expect(at.every((k) => k >= 0)).toBe(true);
    expect(median(at)).toBe(42);
    mentions(p.lookFor, ['Each of seeds 1 to 20 gets within 0.01 of f = 0', 'by iteration 42', 'in 7 of the 20']);
  }, 120000);
});
