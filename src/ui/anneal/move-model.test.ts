import { describe, expect, test } from 'vitest';
import { annealDefaults, replayBlock, type AnnealEvent, type AnnealSetup, type AnnealState, type ApplyEvent, type JudgeEvent, type ProposeEvent, type StatisticsEvent } from '../../engine';
import { annealAlgorithm } from '../../engine';
import { createRng } from '../../run/rng';
import { moveView } from './move-model';

const saurus: AnnealSetup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] };
const peaks: AnnealSetup = { problem: 'landscape', function: 'two-peaks' };
const berlin: AnnealSetup = { problem: 'tsp', map: { instance: 'berlin52', n: 10, seed: 1 } };
const start = (setup: AnnealSetup): AnnealState => annealAlgorithm.start(setup, createRng(1)).state;

/** A move made up by hand, as far as `upTo` of its phases. */
const move = (
  setup: AnnealSetup,
  judge: Partial<JudgeEvent>,
  apply: Partial<ApplyEvent>,
  upTo = 4,
  extra: { propose?: Partial<ProposeEvent>; statistics?: Partial<StatisticsEvent> } = {},
) => {
  const before = start(setup);
  const proposal =
    setup.problem === 'datasaurus'
      ? ({ kind: 'point', index: 56, from: [55.3846, 97.1795], to: [55.4146, 97.0895] } as const)
      : setup.problem === 'landscape'
        ? ({ kind: 'place', from: [0, 0], to: [1, -1] } as const)
        : ({ kind: 'tour', move: 'inversion', first: 1, second: 4 } as const);
  const events = [
    { stage: 'm1', micro: null, phase: 'propose', move: 1, number: 12001, temperature: 0.37, proposal, ...extra.propose },
    { stage: 'm1', micro: 1, phase: 'judge', before: 4, after: 6, delta: 2, p: 0.37, u: 0.2, passed: true, ...judge },
    ...(setup.problem === 'datasaurus'
      ? [{ stage: 'm1', micro: 2, phase: 'statistics', checked: true, before: [54.26327, 47.83225, 16.76514, 26.9354, -0.06447], after: [54.26327, 47.83225, 16.76514, 26.9354, -0.06447], changed: [false, false, false, false, false], ...extra.statistics }]
      : []),
    { stage: 'm1', micro: 3, phase: 'apply', outcome: 'worse', value: 1, cost: 1, ...apply },
  ] as AnnealEvent[];
  const so = replayBlock(setup, before, events.slice(0, upTo));
  return moveView(setup, { ...annealDefaults(setup).params, rule: (extra.propose?.temperature === null ? 'greedy' : 'fixed') as never }, so);
};

describe('the move on show', () => {
  test('has nothing to show before the first move', () => {
    const view = moveView(saurus, annealDefaults(saurus).params, replayBlock(saurus, start(saurus), []));
    expect(view).toEqual({ title: 'This move', outcome: undefined, proposal: undefined, judge: undefined, statistics: undefined });
  });

  test('reveals one part for each step', () => {
    expect([1, 2, 3, 4].map((upTo) => {
      const v = move(saurus, {}, {}, upTo);
      return [!!v.proposal, !!v.judge, !!v.statistics, !!v.outcome];
    })).toEqual([
      [true, false, false, false],
      [true, true, false, false],
      [true, true, true, false],
      [true, true, true, true],
    ]);
    expect(move(saurus, {}, {}).title).toBe('Move 12,001');
  });

  test('describes the proposal of each example', () => {
    expect(move(saurus, {}, {}).proposal!.text).toBe('Point 57 of 142, picked at random: (55.385, 97.180) → (55.415, 97.090)');
    expect(move(peaks, {}, {}).proposal!.text).toBe('A step from (0.00, 0.00) to (1.00, −1.00), drawn from a normal distribution around where the walker stands.');
    expect(move(berlin, {}, {}).proposal!.text).toBe('Reverse the part of the tour from stop 2 to stop 5.');
    const other = (kind: 'swap' | 'insertion') => move(berlin, {}, {}, 4, { propose: { proposal: { kind: 'tour', move: kind, first: 4, second: 1 } } }).proposal!.text;
    expect(other('swap')).toBe('Swap the cities at stops 5 and 2.');
    expect(other('insertion')).toBe('Take the city at stop 5 and put it at stop 2.');
    // the compass: where the shape is and which way the point went, as angles on screen (y downwards)
    const compass = move(saurus, {}, {}).proposal!.compass!;
    expect(compass.moved).toBeCloseTo(Math.atan2(0.09, 0.03), 10);
    expect(compass.toShape).toBeDefined();
    expect(move(peaks, {}, {}).proposal!.compass).toBeUndefined();
  });

  test('compares the two values and says whether the second is better', () => {
    expect(move(saurus, { before: 4, after: 6, delta: 2 }, {}).judge).toMatchObject({ label: 'Distance of this point to the shape', before: '4.000', after: '6.000', badge: 'worse' });
    expect(move(saurus, { before: 4, after: 3, delta: -1, p: 1, u: null }, {}).judge).toMatchObject({ badge: 'better', why: 'A better move is always taken.' });
    expect(move(peaks, { before: 0.5, after: 0.5, delta: 0, p: 0.4 }, {}).judge).toMatchObject({ label: 'f at the walker’s place', badge: 'equal' });
    // two values that differ never read alike
    const close = move(saurus, { before: 4.0000021, after: 4.0000043, delta: 0.0000022 }, {}).judge!;
    expect(close.before).not.toBe(close.after);
    expect(move(berlin, { before: 29000, after: 28500, delta: -500 }, {}).judge).toMatchObject({ label: 'Length of the tour', before: '29,000', after: '28,500' });
  });

  test("states each rule's chance in words", () => {
    const judge = (over: Partial<JudgeEvent>, propose: Partial<ProposeEvent> = {}) => move(saurus, over, {}, 2, { propose }).judge!;
    expect(judge({ delta: 2, p: 0.37 }).why).toBe('The paper’s rule: not better, so p = T = 0.37, however much worse.');
    expect(judge({ delta: 2, p: 0, u: null, passed: false }, { temperature: null }).why).toBe('Only better moves are taken, so p = 0.');
    const metropolis = moveView(peaks, annealDefaults(peaks).params, replayBlock(peaks, start(peaks), [
      { stage: 'm1', micro: null, phase: 'propose', move: 1, number: 1, temperature: 0.3, proposal: { kind: 'place', from: [0, 0], to: [1, -1] } },
      { stage: 'm1', micro: 1, phase: 'judge', before: 0.126, after: 0.098, delta: 0.0278, p: 0.911, u: 0.95, passed: false },
    ])).judge!;
    expect(metropolis.why).toBe('Metropolis: worse by 0.0278, so p = exp(−0.0278 / 0.3) = 0.911.');
    expect(metropolis).toMatchObject({ u: '0.950', verdict: 'u is not below p: refuse', draw: { p: 0.911, u: 0.95 } });
    expect(judge({ u: 0.2, passed: true }).verdict).toBe('u is below p: take it');
    // no better and no worse: the paper's rule still leaves it to chance, Metropolis takes it
    expect(judge({ delta: 0, p: 0.37 }).why).toBe('The paper’s rule: not better, so p = T = 0.37, however much worse.');
    const level = moveView(peaks, annealDefaults(peaks).params, replayBlock(peaks, start(peaks), [
      { stage: 'm1', micro: null, phase: 'propose', move: 1, number: 1, temperature: 0.3, proposal: { kind: 'place', from: [0, 0], to: [1, -1] } },
      { stage: 'm1', micro: 1, phase: 'judge', before: 0.5, after: 0.5, delta: 0, p: 1, u: null, passed: true },
    ])).judge!;
    expect(level.why).toBe('No worse, so it is taken.');
    expect(judge({ p: 1, u: null }).draw).toBeUndefined();
    expect(judge({ delta: 50, p: 0.0000002, u: 0.5, passed: false }).why).toContain('p = T = less than 0.001');
    // a draw that nearly equals the chance still reads on its own side of it
    expect(judge({ p: 0.4, u: 0.39999999 }).u).not.toBe('0.400');
  });

  test('shows the statistics the move would leave, or that there was nothing to check', () => {
    const checked = move(saurus, {}, { outcome: 'stats' }, 4, { statistics: { after: [54.26327, 47.829999, 16.76514, 26.9354, -0.06447], changed: [false, true, false, false, false] } });
    expect(checked.statistics!.rows![1]).toEqual({ name: 'mean y', must: '47.83', after: '47.8299', same: false });
    expect(checked.statistics!.rows![4]).toEqual({ name: 'correlation', must: '−0.06', after: '−0.0644', same: true });
    expect(checked.outcome).toEqual({ kind: 'stats', text: '✗ Refused: mean y would change' });
    const two = move(saurus, {}, { outcome: 'stats' }, 4, { statistics: { changed: [true, false, false, true, false] } });
    expect(two.outcome!.text).toBe('✗ Refused: mean x and sd y would change');
    const skipped = move(saurus, { passed: false }, { outcome: 'refused' }, 4, { statistics: { checked: false, after: null, changed: null } });
    expect(skipped.statistics).toEqual({ note: 'Not needed: the move is already refused.' });
    expect(move(peaks, {}, {}).statistics).toBeUndefined();
  });

  test('says what became of the move', () => {
    const text = (outcome: ApplyEvent['outcome']) => move(peaks, {}, { outcome }).outcome!.text;
    expect(text('better')).toBe('✓ Taken: it is better');
    expect(text('equal')).toBe('✓ Taken: no better, no worse');
    expect(text('worse')).toBe('✓ Taken, although it is worse');
    expect(text('refused')).toBe('✗ Refused: the solution stays as it was');
  });
});
