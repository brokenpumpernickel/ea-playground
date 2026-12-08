import { describe, expect, test } from 'vitest';
import { applyTourMove, tspDistance, tspInstance } from '../../engine';
import { ends, grouped, mentions, movesOf, play, preset } from './presets-support';

const annealing = preset('04-tour-annealing');
const better = preset('05-tour-only-better');
const map = tspInstance({ instance: 'berlin52', n: 10, seed: 1 });
const length = (tour: readonly number[]) => tour.reduce((sum, city, k) => sum + tspDistance(map.rule, map.coordinates[city]!, map.coordinates[tour[(k + 1) % tour.length]!]!), 0);
const tourOf = (solution: { kind: string }) => (solution as unknown as { tour: number[] }).tour;

describe('berlin52, with annealing', () => {
  test('ends on the shortest tour known', () => {
    const { run, end } = play(annealing);
    expect(map.optimum).toBe(7542);
    expect(run.snapshot(0).state.value).toBe(30359);
    expect(end.value).toBe(7542);
    expect(end.best.move).toBe(123466);
    const best = ends(annealing, 30).map((s) => s.best.value);
    expect(best.filter((v) => v === 7542)).toHaveLength(19);
    const worst = (100 * (Math.max(...best) - 7542)) / 7542;
    expect(worst).toBeLessThan(5.7);
    expect(worst).toBeGreaterThan(5.6);
    mentions(annealing.lookFor, [grouped(30359), grouped(7542), 'move 123,466 of 200,000', '19 reach it', 'within 5.7%']);
  }, 300000);
});

describe('berlin52, only better', () => {
  test('stops at a tour no reversal can shorten', () => {
    const { run, end } = play(better);
    expect(end.value).toBe(8055);
    expect(((100 * (8055 - 7542)) / 7542).toFixed(1)).toBe('6.8');
    expect(end.best.move).toBe(6707);
    // no move after the last improvement is taken
    expect(Array.from({ length: 193 }, (_, k) => movesOf(run, k + 8, 1000)).flat().every((m) => m.outcome === 'refused')).toBe(true);
    const tour = tourOf(end.solution);
    for (let i = 0; i < tour.length; i++) for (let j = i + 1; j < tour.length; j++) expect(length(applyTourMove(tour, 'inversion', i, j))).toBeGreaterThanOrEqual(8055);
    expect(ends(better, 30).filter((s) => s.best.value === 7542)).toHaveLength(0);
    mentions(better.lookFor, [grouped(8055), '6.8% longer', 'move 6,707', grouped(200000 - 6707), 'none reaches 7,542']);
  }, 300000);
});
