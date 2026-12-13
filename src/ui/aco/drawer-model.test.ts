import { describe, expect, it } from 'vitest';
import { acoDefaults, acoSetupOf, type AcoSetup } from '../../engine';
import { acoDraftOf, choose, fieldText, rescales, resetChanges, tau0Defaults, toAcoParams, toAcoSetup, validateAcoDraft } from './drawer-model';

const burma = acoSetupOf('tsp', { instance: 'burma14', n: 10, seed: 1 });
const running = { setup: burma as AcoSetup, params: { ...acoDefaults(burma).params, rule: 'ranked' as const, alpha: 2 }, seed: 7 };
const draft = () => acoDraftOf(running.setup, running.params, running.seed);

describe('the colony drawer', () => {
  it('shows the run as it is, and reads back the same setup and parameters', () => {
    const d = draft();
    expect(d).toMatchObject({ problem: 'tsp', ants: '14', alpha: '2', rule: 'ranked', iterations: '100', atOptimum: false, seed: '7', function: 'two-peaks', values: '41' });
    expect(toAcoSetup(d)).toEqual(burma);
    expect(toAcoParams(d)).toEqual(running.params);
    expect(validateAcoDraft(d)).toEqual({});
    expect(resetChanges(d, burma, 7)).toEqual([]);
  });

  it('names what is wrong, field by field, and an empty field is not zero', () => {
    const errors = validateAcoDraft({ ...draft(), ants: '0', tau0: '', alpha: '11', rho: '0', q: '-1', elite: '-1', ranked: '2.5', iterations: '2001', seed: 'x' });
    expect(errors).toEqual({
      ants: 'The number of ants must be a whole number from 1 to 100.',
      tau0: 'τ0 must be a number above 0.',
      alpha: 'α must be a number from 0 to 10.',
      rho: 'ρ must be a number above 0 and at most 1.',
      q: 'Q must be a number above 0.',
      elite: 'e must be a number from 0 to 100.',
      ranked: 'n must be a whole number from 1 to 100.',
      iterations: 'The number of iterations must be a whole number from 1 to 2,000.',
      seed: 'The seed must be a whole number from 0 to 4294967295.',
    });
    expect(validateAcoDraft({ ...draft(), problem: 'grid', values: '65' })).toEqual({ values: 'The number of values must be a whole number from 8 to 64.' });
    expect(validateAcoDraft({ ...draft(), map: { instance: 'circle', n: '3', seed: '1' } }).mapN).toMatch(/number of cities/);
  });

  it('gives τ0 its two defaults: m / L_nn, and with the bounds 1 / (ρ L_nn)', () => {
    // burma14's nearest-neighbour tour is 3,841 long
    expect(tau0Defaults(draft())).toEqual({ usual: 14 / 3841, bounded: 1 / (0.5 * 3841) });
    expect(tau0Defaults({ ...draft(), problem: 'grid', rho: '0.1', q: '2' })).toEqual({ usual: 1, bounded: 20 });
    expect(tau0Defaults({ ...draft(), rho: '' })).toBeUndefined();
    expect(fieldText(14 / 3841)).toBe('0.003645');
  });

  it('moves τ0 with the number of ants while it is at its default, and not after it was typed', () => {
    const more = choose(draft(), running, { ants: '28' });
    expect(more).toMatchObject({ ants: '28', tau0: fieldText(28 / 3841) });
    expect(choose(more, running, { ants: '7' })).toMatchObject({ ants: '7', tau0: fieldText(7 / 3841) });
    const typed = choose({ ...draft(), tau0: '0.5' }, running, { ants: '28' });
    expect(typed).toMatchObject({ ants: '28', tau0: '0.5' });
    expect(resetChanges(more, burma, 7)).toEqual(['ants', 'tau0']);
  });

  it('takes another map’s own ants, τ0 and parameters, keeping the rule; and the run’s again on its way back', () => {
    const berlin = choose(draft(), running, { map: { instance: 'berlin52', n: '10', seed: '1' } });
    expect(rescales(berlin, burma)).toBe(true);
    expect(berlin).toMatchObject({ ants: '52', rule: 'ranked', alpha: '1', iterations: '200', elite: '52', seed: '7' });
    expect(resetChanges(berlin, burma, 7)).toEqual(['map', 'ants', 'tau0']);
    const back = choose(berlin, running, { map: { instance: 'burma14', n: '10', seed: '1' } });
    expect(back).toEqual(draft());
  });

  it('takes the other example’s own settings and seed', () => {
    const grid = choose(draft(), running, { problem: 'grid' });
    expect(grid).toMatchObject({ problem: 'grid', function: 'two-peaks', values: '41', ants: '20', tau0: '1', rho: '0.1', rule: 'all', iterations: '50', seed: '1' });
    expect(resetChanges(grid, burma, 7)).toEqual(['problem', 'seed']);
    expect(choose(grid, running, { problem: 'tsp' })).toEqual(draft());
  });

  it('leaves a map half typed alone', () => {
    const half = choose(draft(), running, { map: { instance: 'circle', n: '', seed: '1' } });
    expect(half).toMatchObject({ ants: '14', alpha: '2' });
  });
});
