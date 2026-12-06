import { describe, expect, test } from 'vitest';
import { cgpShape, curvePoints, scoreProgram } from '../../engine';
import { createFakeScheduler } from '../../run/fake-scheduler';
import { codeModel } from './code-model';
import { curveModel, truthModel } from './behaviour-model';
import { createCgpSession } from './session.svelte';
import { shownProgram } from './shown';

const quartic = cgpShape({ task: 'quartic', rows: 1, cols: 2, xor: true });
const genes = [2, 0, 0, 0, 2, 0, 3]; // n2 = x × x; n3 = n2 + x; y = n3, that is x² + x
const half = cgpShape({ task: 'half-adder', rows: 1, cols: 1, xor: true });
const xor = [2, 0, 1, 2, 0]; // sum = XOR(a, b), carry = a

describe('the curve', () => {
  const model = curveModel(quartic, { genes, base: null, evaluated: true });

  test('target and program at the 21 points', () => {
    expect(model.points.map((p) => p.x)).toEqual(curvePoints);
    expect(model.points[20]).toMatchObject({ x: 1, target: 4, program: 2, before: null });
    expect(model.points.every((p) => Math.abs(p.program! - (p.x * p.x + p.x)) < 1e-12)).toBe(true);
  });

  test('the frame holds the target; a program beyond it is drawn at the edge and said', () => {
    expect(model.points.every((p) => p.target >= model.yMin && p.target <= model.yMax)).toBe(true);
    expect(model.clipped).toBe(false);
    expect(curveModel(quartic, { genes: [2, 0, 0, 0, 2, 0, 0], base: null, evaluated: true }).clipped).toBe(false); // y = x
    // n2 = 1 ÷ x, n3 = n2 × n2: 100 at x = 0.1
    const far = curveModel(quartic, { genes: [3, 1, 0, 2, 2, 2, 3], base: null, evaluated: true });
    expect(far.clipped).toBe(true);
    expect(far.points.every((p) => p.drawn.program! >= far.yMin && p.drawn.program! <= far.yMax)).toBe(true);
  });

  test('nothing of the program is given away before it is evaluated', () => {
    const hidden = curveModel(quartic, { genes, base: genes, evaluated: false });
    expect(hidden.points.every((p) => p.program === null && p.drawn.program === null)).toBe(true);
    expect(hidden.points.every((p) => p.before !== null)).toBe(true);
  });
});

describe('the truth table', () => {
  test('wanted and given, bit by bit', () => {
    const table = truthModel(half, { genes: xor, base: null, evaluated: true });
    expect(table.inputs).toEqual(['a', 'b']);
    expect(table.outputs).toEqual(['sum', 'carry']);
    expect(table.rows.map((r) => [r.inputs.join(''), ...r.cells.map((c) => `${c.want}${c.got}${c.ok ? '✓' : '✕'}`)])).toEqual([
      ['00', '00✓', '00✓'],
      ['01', '11✓', '00✓'],
      ['10', '11✓', '01✕'],
      ['11', '00✓', '11✓'],
    ]);
  });

  test('hidden until evaluated', () => {
    const table = truthModel(half, { genes: xor, base: null, evaluated: false });
    expect(table.rows.every((r) => r.cells.every((c) => c.got === null && c.ok === null))).toBe(true);
  });
});

describe('the program as code', () => {
  test('the lines of the nodes in use and the outputs', () => {
    const code = codeModel(quartic, genes, null);
    expect(code.lines.map((l) => [l.text, l.mark])).toEqual([['n2 = x × x', ''], ['n3 = n2 + x', ''], ['y = n3', '']]);
    expect(code.note).toBe('');
  });

  test('changed, added and dropped lines are marked', () => {
    // n3 = n2 + 1
    expect(codeModel(quartic, [2, 0, 0, 0, 2, 1, 3], genes).lines.map((l) => [l.text, l.mark])).toEqual([['n2 = x × x', ''], ['n3 = n2 + 1', 'changed'], ['y = n3', '']]);
    // y = n2: n3 drops out, and shows as it was
    const dropped = codeModel(quartic, [2, 0, 0, 0, 2, 1, 2], genes);
    expect(dropped.lines.map((l) => [l.text, l.mark])).toEqual([['n2 = x × x', ''], ['n3 = n2 + x', 'removed'], ['y = n2', 'changed']]);
    expect(dropped.note).toBe('2 lines differ from the parent before');
    // and back again
    expect(codeModel(quartic, genes, [2, 0, 0, 0, 2, 0, 2]).lines.map((l) => l.mark)).toEqual(['', 'added', 'changed']);
  });

  test('a change to unused genes leaves the code as it was', () => {
    const code = codeModel(quartic, [2, 0, 0, 3, 1, 1, 2], [2, 0, 0, 0, 2, 0, 2]);
    expect(code.lines.every((l) => l.mark === '')).toBe(true);
    expect(code.note).toBe('same program as the parent before');
  });

  test('one differing line is said in the singular', () => {
    expect(codeModel(quartic, [0, 0, 0, 0, 2, 0, 3], genes).note).toBe('1 line differs from the parent before');
  });
});

describe('against a run', () => {
  test('the shown program\'s curve has the engine\'s error', () => {
    const session = createCgpSession({ scheduler: createFakeScheduler() });
    const shape = cgpShape(session.run.setup);
    for (let g = 0; g < 30; g++) {
      session.stepGeneration();
      const shown = shownProgram(session.view);
      const model = curveModel(shape, shown);
      const error = model.points.reduce((sum, p) => sum + Math.min(1000, Math.abs(p.program! - p.target)), 0);
      expect(error).toBeCloseTo(session.run.snapshot(g + 1).state.parent.error, 9);
      expect(scoreProgram(shape, shown.genes).error).toBe(session.run.snapshot(g + 1).state.parent.error);
    }
  });
});
