import { describe, expect, it } from 'vitest';
import { acceptanceChance, temperatureAt } from './rules';

describe('the three acceptance rules', () => {
  it('Metropolis takes whatever is not worse, and a worse move with chance exp(−Δ/T)', () => {
    expect(acceptanceChance('metropolis', -3, 2)).toBe(1);
    expect(acceptanceChance('metropolis', 0, 2)).toBe(1);
    expect(acceptanceChance('metropolis', 0, 0)).toBe(1); // not worse, even when frozen
    expect(acceptanceChance('metropolis', 2, 2)).toBeCloseTo(0.367879, 6);
    expect(acceptanceChance('metropolis', 1, 0.25)).toBeCloseTo(0.018316, 6);
    expect(acceptanceChance('metropolis', 1, 0)).toBe(0);
  });

  it("the paper's rule takes a strictly better move, and anything else with chance T however much worse", () => {
    expect(acceptanceChance('fixed', -0.001, 0.3)).toBe(1);
    expect(acceptanceChance('fixed', 0, 0.3)).toBe(0.3);
    expect(acceptanceChance('fixed', 0.001, 0.3)).toBe(0.3);
    expect(acceptanceChance('fixed', 1000, 0.3)).toBe(0.3);
  });

  it('only-better takes strictly better moves and nothing else, whatever T', () => {
    expect(acceptanceChance('greedy', -0.001, 5)).toBe(1);
    expect(acceptanceChance('greedy', 0, 5)).toBe(0);
    expect(acceptanceChance('greedy', 1, 5)).toBe(0);
  });
});

describe('the temperature of a block', () => {
  const at = (curve: 'geometric' | 'linear' | 'smooth' | 'constant', start: number, end: number, blocks: number) =>
    Array.from({ length: blocks + 1 }, (_, k) => temperatureAt({ curve, start, end }, k + 1, blocks));

  it('goes from the start value in block 1 to the end value in the last planned block, and stays there', () => {
    expect(at('geometric', 100, 1, 3)).toEqual([100, 10, 1, 1]);
    expect(at('linear', 10, 0, 3)).toEqual([10, 5, 0, 0]);
  });

  it('follows an S-curve when smooth', () => {
    const values = at('smooth', 0.4, 0.01, 5);
    [0.4, 0.35125, 0.205, 0.05875, 0.01, 0.01].forEach((value, k) => expect(values[k]).toBeCloseTo(value, 10));
  });

  it('never moves when constant, and one planned block runs at the start value', () => {
    expect(at('constant', 0.7, 0.1, 3)).toEqual([0.7, 0.7, 0.7, 0.7]);
    expect(temperatureAt({ curve: 'geometric', start: 5, end: 1 }, 1, 1)).toBe(5);
  });
});
