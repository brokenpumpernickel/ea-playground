import { describe, expect, test } from 'vitest';
import { colonyOf, replayIteration, type AcoGridSetup } from '../../engine';
import { landingChances } from './grid-model';
import { ends, mentions, play, preset } from './presets-support';

const corners = preset('07-peaks-empty-corners');
const rastrigin = preset('08-rastrigin-all-ants');
const at = (setup: AcoGridSetup, x: number, y: number) => {
  const colony = colonyOf(setup);
  return colony.valueOf([colony.values.indexOf(x), colony.values.indexOf(y)]);
};

describe('two peaks, ranked', () => {
  test('after iteration 13, half the next ants are expected on the empty corners', () => {
    const setup = corners.setup as AcoGridSetup;
    const colony = colonyOf(setup);
    const { run, end, found } = play(corners);
    const so = replayIteration(setup, run.snapshot(13).state, []);
    const chances = landingChances({ setup, params: corners.params, so }).sort((a, b) => b.p - a.p);
    const top = chances.slice(0, 4).map((c) => [colony.values[c.x], colony.values[c.y]]);
    expect(top).toEqual([[2.75, 3.25], [-3, 3.25], [2.75, -2.25], [-3, -2.25]]);
    expect(at(setup, -3, 3.25)).toBeLessThan(0.02);
    expect(at(setup, 2.75, -2.25)).toBeLessThan(0.02);
    expect(at(setup, 2.75, 3.25)).toBeGreaterThan(0.5);
    expect(at(setup, -3, -2.25)).toBeGreaterThan(0.5);
    const empty = chances.filter((c) => colony.valueOf([c.x, c.y]) < 0.05).reduce((sum, c) => sum + c.p, 0);
    expect(empty).toBeGreaterThan(0.45);
    expect(empty).toBeLessThan(0.55);
    expect(run.snapshot(13).state.ants.filter((a) => a.value < 0.05)).toHaveLength(15);
    expect([end.best!.value.toFixed(3), found]).toEqual(['0.882', 23]);
    expect(ends(corners, 20).filter((r) => r.reached)).toHaveLength(4);
    mentions(corners.lookFor, ['the end of iteration 13', 'x = −3 and 2.75', 'y = −2.25 and 3.25', 'q is under 0.02', 'About half', '15 of 20 landed', 'q = 0.882, from iteration 23', '4 reach']);
  }, 120000);
});

describe('Rastrigin, all ants', () => {
  test('seed 2 stays spread and ends one hollow from the centre; iteration best does better', () => {
    const setup = rastrigin.setup as AcoGridSetup;
    const colony = colonyOf(setup);
    const { end } = play(rastrigin);
    expect(end.best!.value.toFixed(3)).toBe('0.985');
    expect(end.best!.path.map((k) => colony.values[k])).toEqual([-1.024, 0]);
    expect(end.lambda).toBe(20.5);
    expect(ends(rastrigin, 20).filter((r) => r.reached)).toHaveLength(9);
    const iterationBest = { ...rastrigin, params: { ...rastrigin.params, rule: 'iteration-best' as const } };
    expect(ends(iterationBest, 20).filter((r) => r.reached)).toHaveLength(18);
    mentions(rastrigin.lookFor, ['q = 0.985 at (−1.02, 0)', 'λ = 20.5', 'half the 41 values', '9 of seeds 1 to 20', 'reaches it in 18']);
  }, 120000);
});
