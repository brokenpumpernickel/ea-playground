import { describe, expect, test } from 'vitest';
import { annealAlgorithm, annealDefaults, landscapeFunctionInfo, replayBlock, type AnnealEvent, type AnnealSetup, type AnnealState, type BlockSoFar, type LandscapeFunction } from '../../engine';
import { createRun } from '../../run';
import { createRng } from '../../run/rng';
import { landscapeOf, namedMarks, placeText, walkerView } from './walker-model';

const peaks = { problem: 'landscape', function: 'two-peaks' } as const satisfies AnnealSetup;

const reference = (blocks: number) => {
  const params = annealDefaults(peaks).params;
  const run = createRun(annealAlgorithm, { setup: peaks, params, seed: 7 });
  for (let k = 0; k < blocks; k++) run.forwardCycle();
  return { run, params };
};
/** The view with the cursor `events` events into block `cycle`. */
const shown = (cycle: number, events?: number) => {
  const { run, params } = reference(Math.max(cycle, 1));
  const state = (block: number): AnnealState => run.snapshot(block).state;
  const so: BlockSoFar = cycle === 0 ? { ...state(0), moves: 0, visited: [] } : replayBlock(peaks, state(cycle - 1), run.events(cycle).slice(0, events));
  return { view: walkerView(peaks, { state, cycle, so, params }), so, state, run };
};
const xy = ([x, y]: readonly [number, number]) => ({ x, y });
const placeOf = (solution: AnnealState['solution']) => {
  if (solution.kind !== 'place') throw new Error('not a place');
  return xy(solution.at);
};

describe('the walker', () => {
  test('starts on one place, with nothing proposed', () => {
    const { view, state } = shown(0);
    const start = placeOf(state(0).solution);
    expect(view.walker).toEqual(start);
    expect(view.best).toEqual(start);
    expect(view.dots).toEqual([start]);
    expect(view.path).toEqual([start]);
    expect(view.proposal).toBeUndefined();
    expect(view.ring).toEqual({ ...start, sigma: 1 });
    expect(view.cards.map((c) => c.name)).toEqual(['f where it stands (make it large)', 'best so far', 'it stands at']);
    expect(view.cards[0]!.value).toBe(state(0).value.toFixed(3));
    expect(view.cards[2]!.value).toBe(`(${start.x.toFixed(2)}, ${start.y.toFixed(2)})`.replace(/-/g, '−'));
  });

  test('shows a proposal as open until it is applied, then as taken or refused', () => {
    const { run } = reference(5);
    const find = (outcome: 'refused' | 'better') => {
      for (let cycle = 1; cycle <= 5; cycle++) {
        const list = run.events(cycle);
        const at = list.findIndex((e: AnnealEvent) => 'phase' in e && e.phase === 'apply' && e.outcome === outcome);
        if (at >= 0) return { cycle, apply: at };
      }
      throw new Error(`no ${outcome} move`);
    };
    for (const [outcome, fate] of [['refused', 'refused'], ['better', 'taken']] as const) {
      const { cycle, apply } = find(outcome);
      const judged = shown(cycle, apply);
      const done = shown(cycle, apply + 1);
      const proposal = judged.so.last!.propose.proposal;
      if (proposal.kind !== 'place') throw new Error('not a place');
      expect(judged.view.proposal).toEqual({ from: xy(proposal.from), to: xy(proposal.to), fate: 'open' });
      expect(judged.view.walker).toEqual(xy(proposal.from));
      expect(done.view.proposal!.fate).toBe(fate);
      expect(done.view.walker).toEqual(xy(fate === 'taken' ? proposal.to : proposal.from));
      // the ring of the step stays where the step was drawn from
      expect(done.view.ring).toEqual({ ...xy(proposal.from), sigma: 1 });
    }
  });

  test('keeps every place it has stood on, and draws its last moves', () => {
    const { view, state, so } = shown(5);
    const places = [placeOf(state(0).solution), ...[1, 2, 3, 4, 5].flatMap((k) => state(k).visited.map(xy))];
    expect(places.length).toBeGreaterThan(14);
    expect(view.dots).toEqual(places);
    expect(view.path).toEqual(places.slice(-13));
    expect(view.path.at(-1)).toEqual(view.walker);
    expect(view.best).toEqual(placeOf(so.best.solution));
    expect(view.note).toBe(`Dots: the ${places.length} places it has stood on, fainter with age. Line: its last 12 moves. Ring: one step, σ = 1.`);
    // part way through a block the dots end at the cursor
    expect(shown(2, 6).view.dots.length).toBeLessThan(shown(2).view.dots.length + 1);
    expect(shown(2, 6).view.dots.at(-1)).toEqual(shown(2, 6).view.walker);
  });

  test('keeps only the newest two thousand places', () => {
    const at = (k: number) => [k, k] as const;
    const state = (block: number) => ({ solution: { kind: 'place', at: at(0) }, visited: Array.from({ length: 900 }, (_, k) => at((block - 1) * 900 + k + 1)) }) as unknown as AnnealState;
    const so = { solution: { kind: 'place', at: at(4500) }, visited: state(5).visited, best: { value: 0, solution: { kind: 'place', at: at(1) } }, value: 0 } as unknown as BlockSoFar;
    const view = walkerView(peaks, { state, cycle: 5, so, params: annealDefaults(peaks).params });
    expect(view.dots).toHaveLength(2000);
    expect(view.dots[0]).toEqual({ x: 2501, y: 2501 });
    expect(view.dots.at(-1)).toEqual({ x: 4500, y: 4500 });
    expect(view.note).toContain('the last 2,000 places');
  });
});

describe('the cards', () => {
  test('give the value now and the best so far, and say which way the function runs', () => {
    const { view, so } = shown(5, 6);
    expect(so.best.value).not.toBe(so.value);
    expect(view.cards.slice(0, 2).map((c) => c.value)).toEqual([so.value.toFixed(3), so.best.value.toFixed(3)]);
    const setup = { problem: 'landscape', function: 'himmelblau' } as const;
    const params = annealDefaults(setup).params;
    const state = annealAlgorithm.start(setup, createRng(1)).state;
    const himmelblau = walkerView(setup, { state: () => state, cycle: 0, so: { ...state, moves: 0, visited: [] }, params });
    expect(himmelblau.cards[0]!.name).toBe('f where it stands (make it small)');
    expect(himmelblau.ring.sigma).toBe(0.5);
    expect(himmelblau.note).toContain('σ = 0.5.');
  });
});

describe('the names on the plots', () => {
  const walker = { x: 1, y: 2 };
  const to = { x: 2, y: 2 };
  const names = (best: { x: number; y: number }, fate?: 'open' | 'taken' | 'refused') =>
    namedMarks({ walker, best, ...(fate ? { proposal: { from: walker, to, fate } } : {}) }).map(({ text, at }) => [text, at]);

  test('name the move being judged first, then the walker and the best place', () => {
    const best = { x: -1, y: 0 };
    expect(names(best, 'open')).toEqual([['proposed', to], ['walker', walker], ['best', best]]);
    expect(names(best, 'refused')).toEqual([['refused', to], ['walker', walker], ['best', best]]);
    // a move that was taken is where the walker now stands
    expect(names(best, 'taken')).toEqual([['walker', walker], ['best', best]]);
  });

  test('are one name where the walker stands on its best place', () => {
    expect(names({ ...walker }, 'open')).toEqual([['proposed', to], ['walker · best', walker]]);
  });
});

describe('the picture of a function', () => {
  test('is brighter where it is better, whichever way the function runs', () => {
    for (const name of ['two-peaks', 'rastrigin', 'himmelblau'] as LandscapeFunction[]) {
      const info = landscapeOf(name);
      const f = landscapeFunctionInfo[name].objective(1, 2);
      expect(info.fitnessAt(1, 2)).toBeCloseTo(landscapeFunctionInfo[name].goal === 'maximise' ? f : -f, 12);
      expect(landscapeOf(name)).toBe(info);
    }
  });

  test('gives x, y and f at a place', () => {
    expect(placeText(peaks, { x: 3, y: 3 })).toBe('x = 3.00, y = 3.00, f = 1.000');
    const himmelblau = { problem: 'landscape', function: 'himmelblau' } as const;
    expect(placeText(himmelblau, { x: 0, y: 2 })).toBe('x = 0.00, y = 2.00, f = 90.000');
    const rastrigin = { problem: 'landscape', function: 'rastrigin' } as const;
    expect(placeText(rastrigin, { x: -1, y: 0 })).toBe('x = −1.00, y = 0.00, f = 1.000');
  });
});
