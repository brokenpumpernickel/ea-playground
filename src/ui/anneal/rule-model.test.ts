import { describe, expect, test } from 'vitest';
import { annealAlgorithm, annealDefaults, replayBlock, type AnnealParams, type AnnealSetup, type BlockSoFar } from '../../engine';
import { createRun } from '../../run';
import { ruleView } from './rule-model';

const saurus: AnnealSetup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] };
const berlin: AnnealSetup = { problem: 'tsp', map: { instance: 'berlin52', n: 10, seed: 1 } };
const peaks: AnnealSetup = { problem: 'landscape', function: 'two-peaks' };
/** The panel for a block that stands just after a made-up judgement. */
const judged = (delta: number, p: number, tally = { better: 0, equal: 0, worse: 0, refused: 0, stats: 0 }) =>
  ruleView(saurus, annealDefaults(saurus).params, 1, { tally, last: { judge: { delta, p } } } as unknown as BlockSoFar);
const view = (setup: AnnealSetup, cycle: number, over: Partial<AnnealParams> = {}, events?: number) => {
  const params = { ...annealDefaults(setup).params, ...over };
  const run = createRun(annealAlgorithm, { setup, params, seed: 1 });
  for (let k = 0; k < cycle; k++) run.forwardCycle();
  const so = replayBlock(setup, run.snapshot(Math.max(0, cycle - 1)).state, cycle === 0 ? [] : run.events(cycle).slice(0, events));
  return ruleView(setup, params, Math.max(1, cycle), so);
};

describe('the chance of a worse move', () => {
  test('is drawn for all three rules, the running one marked, each at its own temperature of this block', () => {
    const v = view(saurus, 1);
    expect(v.curves.map((c) => [c.rule, c.name, c.running])).toEqual([
      ['metropolis', 'Metropolis', false],
      ['fixed', 'Fixed chance (paper)', true],
      ['greedy', 'Only better', false],
    ]);
    expect(v.worst).toBe(0.25); // two and a half steps of 0.1
    const [metropolis, fixed, greedy] = v.curves.map((c) => c.points);
    expect(fixed![0]![1]).toBe(0.4);
    expect(fixed!.at(-1)).toEqual([1, 0.4]);
    expect(greedy!.every(([, p]) => p === 0)).toBe(true);
    // Metropolis at T = 2, the end of the axis being 0.25 worse
    expect(metropolis!.at(-1)![1]).toBeCloseTo(Math.exp(-0.25 / 2), 10);
    expect(view(berlin, 1).worst).toBe(600);
    // the left edge is a move worse by next to nothing, which is not certain to be taken
    expect(metropolis![0]![1]).toBeLessThan(1);
    expect(view(saurus, 1, { rule: 'metropolis' }).curves.map((c) => c.running)).toEqual([true, false, false]);
    // a later block has cooled
    const cooled = view(saurus, 3, { cooling: { ...annealDefaults(saurus).params.cooling, fixed: { curve: 'linear', start: 0.4, end: 0.1 } }, stop: { generationLimit: 3 } });
    expect(cooled.curves[1]!.points[50]![1]).toBeCloseTo(0.1, 10);
  });

  test('marks the move on show once it has been judged, if it is worse', () => {
    const events = createRun(annealAlgorithm, { setup: saurus, params: annealDefaults(saurus).params, seed: 1 });
    events.forwardCycle();
    const list = events.events(1);
    const worse = list.findIndex((e) => 'phase' in e && e.phase === 'judge' && e.delta > 0);
    const better = list.findIndex((e) => 'phase' in e && e.phase === 'judge' && e.delta < 0);
    const judge = list[worse]!;
    if (!('phase' in judge) || judge.phase !== 'judge') throw new Error('no judge');
    expect(view(saurus, 1, {}, worse).mark).toBeUndefined(); // proposed only
    const marked = view(saurus, 1, {}, worse + 1).mark!;
    expect(marked).toEqual({ x: judge.delta / 0.25 > 1 ? 1 : judge.delta / 0.25, p: judge.p, label: `this move: p = 0.4${judge.delta > 0.25 ? ' (further right)' : ''}` });
    expect(view(saurus, 1, {}, better + 1).mark).toBeUndefined();
  });

  test('keeps the mark on the chart, and does not mark a move that is no worse', () => {
    expect(judged(0, 0.4).mark).toBeUndefined();
    expect(judged(1, 0.4).mark).toEqual({ x: 1, p: 0.4, label: 'this move: p = 0.4 (further right)' });
    expect(judged(0.125, 0.4).mark).toEqual({ x: 0.5, p: 0.4, label: 'this move: p = 0.4' });
    expect(judged(0.125, 0.0000002).mark!.label).toBe('this move: p less than 0.001');
    expect(judged(0.125, 0).mark!.label).toBe('this move: p = 0');
  });
});

describe('the temperature and the block', () => {
  test('draws the schedule with the block on show', () => {
    const v = view(saurus, 3);
    expect(v.schedule!.values).toHaveLength(300);
    expect(v.schedule!.values[0]).toBe(0.4);
    expect(v.schedule!.values[299]).toBeCloseTo(0.01, 10);
    expect(v.schedule!.at).toBe(3);
    expect(v.schedule!.title).toBe('Temperature 0.4, a chance from 0 to 1');
    expect(v.schedule!.note).toBe('smooth cooling, one level per 1,000 moves');
    expect(v.schedule!.moves).toBe('300,000 moves');
    expect(view(berlin, 1).schedule!.title).toBe('Temperature 200, in units of tour length');
    expect(view(saurus, 1, { rule: 'metropolis' }).schedule!.title).toBe('Temperature 2, in units of distance');
    expect(view(saurus, 1, { rule: 'greedy' }).schedule).toBeUndefined();
    const constant = { cooling: { ...annealDefaults(saurus).params.cooling, fixed: { curve: 'constant' as const, start: 0.2, end: 0.2 } } };
    expect(view(saurus, 1, constant).schedule!.note).toBe('constant temperature, one level per 1,000 moves');
    // past the planned blocks it stays at the end
    expect(view(saurus, 3, { stop: { generationLimit: 2 } }).schedule!.at).toBe(2);
  });

  test("counts this block's moves by what became of them", () => {
    const v = view(saurus, 1);
    expect(v.tally.map((t) => t.name)).toEqual(['better, taken', 'not better, taken', 'refused by the rule', 'refused by statistics']);
    expect(v.tally.reduce((s, t) => s + t.count, 0)).toBe(1000);
    expect(v.tally.map((t) => t.key)).toEqual(['better', 'worse', 'refused', 'stats']);
    expect(view(berlin, 1).tally.map((t) => t.key)).toEqual(['better', 'worse', 'refused']);
    expect(view(peaks, 1).tally.map((t) => t.key)).toEqual(['better', 'worse', 'refused']);
    expect(judged(1, 0.4, { better: 1, equal: 2, worse: 3, refused: 4, stats: 5 }).tally.map((t) => t.count)).toEqual([1, 5, 4, 5]);
    expect(view(saurus, 0).tally.every((t) => t.count === 0)).toBe(true);
  });
});
