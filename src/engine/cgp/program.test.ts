import { describe, expect, test } from 'vitest';
import {
  cgpFunctions,
  cgpGeneInfo,
  cgpShape,
  cgpTask,
  cgpTaskIds,
  checkCgpGenes,
  nodeAt,
  nodesInUse,
  outputAddresses,
  runProgram,
  scoreProgram,
  validateCgpSetup,
  validValues,
  type CgpSetup,
  type CgpShape,
} from './program';

const setup = (task: CgpSetup['task'], rows = 3, cols = 6, xor = true): CgpSetup => ({ task, rows, cols, xor });

/** A genotype with the named nodes (by address) and outputs; every other node is "function 0 of input 0 and input 0". */
const build = (shape: CgpShape, nodes: Record<number, [string, number, number]>, outs: number[]): number[] => {
  const genes: number[] = [];
  for (let i = 0; i < shape.nodes; i++) {
    const node = nodes[shape.task.inputs.length + i];
    if (node) genes.push(shape.task.functions.findIndex((f) => f.symbol === node[0]), node[1], node[2]);
    else genes.push(0, 0, 0);
  }
  return [...genes, ...outs];
};

describe('the tasks', () => {
  test('there are three curves and three circuits', () => {
    expect(cgpTaskIds).toEqual(['quadratic', 'quartic', 'sextic', 'half-adder', 'parity', 'full-adder']);
    expect(cgpTaskIds.map((id) => cgpTask(id).kind)).toEqual(['curve', 'curve', 'curve', 'circuit', 'circuit', 'circuit']);
  });

  test('a curve has the inputs x and 1, 21 points on −1 … 1 and the four operations', () => {
    const task = cgpTask('quartic');
    expect(task.inputs).toEqual(['x', '1']);
    expect(task.outputs).toEqual(['y']);
    expect(task.functions.map((f) => f.symbol)).toEqual(['+', '−', '×', '÷']);
    expect(task.cases).toHaveLength(21);
    expect(task.cases[0]).toEqual([-1, 1]);
    expect(task.cases[10]).toEqual([0, 1]);
    expect(task.cases[15]).toEqual([0.5, 1]);
    expect(task.targets[15]![0]).toBeCloseTo(0.9375, 12); // 0.0625 + 0.125 + 0.25 + 0.5
    expect(cgpTask('quadratic').targets[15]![0]).toBeCloseTo(0.75, 12);
    expect(cgpTask('sextic').targets[15]![0]).toBeCloseTo(0.140625, 12); // (0.125 − 0.5)²
  });

  test('a circuit lists every row of its truth table', () => {
    const half = cgpTask('half-adder');
    expect([half.inputs, half.outputs]).toEqual([['a', 'b'], ['sum', 'carry']]);
    expect(half.cases).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]]);
    expect(half.targets).toEqual([[0, 0], [1, 0], [1, 0], [0, 1]]);
    expect(cgpTask('parity').targets.map((r) => r[0])).toEqual([1, 0, 0, 1, 0, 1, 1, 0]);
    expect(cgpTask('full-adder').targets).toEqual([[0, 0], [1, 0], [1, 0], [0, 1], [1, 0], [0, 1], [0, 1], [1, 1]]);
  });

  test('XOR can be removed from a circuit and does not touch a curve', () => {
    expect(cgpTask('parity').functions.map((f) => f.symbol)).toEqual(['AND', 'OR', 'XOR', 'NAND', 'NOR']);
    expect(cgpTask('parity', { xor: false }).functions.map((f) => f.symbol)).toEqual(['AND', 'OR', 'NAND', 'NOR']);
    expect(cgpTask('quartic', { xor: false }).functions).toHaveLength(4);
  });

  test('every gate gives its truth table, and division by almost nothing gives 1', () => {
    const table = (name: keyof typeof cgpFunctions) => [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => cgpFunctions[name].apply(a!, b!));
    expect(table('and')).toEqual([0, 0, 0, 1]);
    expect(table('or')).toEqual([0, 1, 1, 1]);
    expect(table('xor')).toEqual([0, 1, 1, 0]);
    expect(table('nand')).toEqual([1, 1, 1, 0]);
    expect(table('nor')).toEqual([1, 0, 0, 0]);
    expect(cgpFunctions.add.apply(2, 3)).toBe(5);
    expect(cgpFunctions.sub.apply(2, 3)).toBe(-1);
    expect(cgpFunctions.mul.apply(2, 3)).toBe(6);
    expect(cgpFunctions.div.apply(3, 2)).toBe(1.5);
    expect(cgpFunctions.div.apply(3, 0)).toBe(1);
    expect(cgpFunctions.div.apply(3, 5e-7)).toBe(1);
    expect(cgpFunctions.div.apply(3, -5e-7)).toBe(1);
    expect(cgpFunctions.div.apply(3, 2e-6)).toBeCloseTo(1_500_000, 4);
  });
});

describe('the genotype', () => {
  const shape = cgpShape(setup('half-adder', 2, 3));

  test('three genes per node, column by column, then an address per output', () => {
    expect(shape.nodes).toBe(6);
    expect(shape.length).toBe(20);
    expect(cgpGeneInfo(shape, 0)).toEqual({ kind: 'function', node: 0 });
    expect(cgpGeneInfo(shape, 4)).toEqual({ kind: 'input', node: 1, port: 'a' });
    expect(cgpGeneInfo(shape, 17)).toEqual({ kind: 'input', node: 5, port: 'b' });
    expect(cgpGeneInfo(shape, 19)).toEqual({ kind: 'output', output: 1 });
  });

  test('a node may connect to the inputs and to any earlier column; an output to anything', () => {
    // inputs 0 and 1; column 1 holds addresses 2 and 3, column 2 holds 4 and 5, column 3 holds 6 and 7
    expect([0, 1, 2].map((g) => validValues(shape, g))).toEqual([5, 2, 2]);
    expect([3, 4, 5].map((g) => validValues(shape, g))).toEqual([5, 2, 2]);
    expect([6, 7, 8].map((g) => validValues(shape, g))).toEqual([5, 4, 4]);
    expect([15, 16, 17].map((g) => validValues(shape, g))).toEqual([5, 6, 6]);
    expect([18, 19].map((g) => validValues(shape, g))).toEqual([8, 8]);
  });

  test('a genotype out of range is named in words', () => {
    const genes = build(shape, {}, [0, 1]);
    expect(checkCgpGenes(shape, genes)).toEqual([]);
    expect(checkCgpGenes(shape, genes.slice(1))).toEqual(['A genotype of this grid has 20 genes, not 19.']);
    const bad = [...genes];
    bad[1] = 2; // the first node connecting to itself
    bad[18] = 8;
    expect(checkCgpGenes(shape, bad)).toEqual(['Gene 2 is 2; it must be a whole number from 0 to 1.', 'Gene 19 is 8; it must be a whole number from 0 to 7.']);
  });

  test('a node and the outputs can be read back', () => {
    const genes = build(shape, { 4: ['XOR', 2, 3] }, [4, 1]);
    expect(nodeAt(shape, genes, 2)).toEqual({ fn: 2, a: 2, b: 3 });
    expect(outputAddresses(shape, genes)).toEqual([4, 1]);
  });
});

describe('the program', () => {
  const shape = cgpShape(setup('half-adder', 1, 3));
  const adder = [2, 0, 1, /* n3 */ 0, 0, 1, /* n4 */ 1, 0, 0, /* outputs */ 2, 3];

  test('only the nodes an output depends on are in use', () => {
    expect(nodesInUse(shape, adder)).toEqual([true, true, false]);
    expect(nodesInUse(shape, [...adder.slice(0, 9), 0, 1])).toEqual([false, false, false]);
    expect(nodesInUse(shape, build(shape, { 2: ['OR', 0, 1], 4: ['AND', 2, 2] }, [4, 4]))).toEqual([true, false, true]);
    // through the second connection only
    expect(nodesInUse(shape, build(shape, { 2: ['OR', 0, 1], 3: ['AND', 0, 2] }, [3, 3]))).toEqual([true, true, false]);
  });

  test('a half adder computes its table and is solved', () => {
    expect(runProgram(shape, adder)).toEqual([[0, 0], [1, 0], [1, 0], [0, 1]]);
    expect(scoreProgram(shape, adder)).toMatchObject({ error: 0, fitness: 0, solved: true });
    expect(Object.is(scoreProgram(shape, adder).fitness, 0)).toBe(true);
  });

  test('the error of a circuit is its number of wrong bits', () => {
    const wrong = [...adder.slice(0, 9), 3, 3]; // sum taken from the AND
    expect(runProgram(shape, wrong).map((r) => r[0])).toEqual([0, 0, 0, 1]);
    expect(scoreProgram(shape, wrong)).toMatchObject({ error: 3, fitness: -3, solved: false });
  });

  test('the error of a curve is the sum of the differences', () => {
    const line = cgpShape(setup('quadratic', 1, 1));
    // y = x: the differences are x², which over −1, −0.9, …, 1 add up to 7.7
    const score = scoreProgram(line, [0, 0, 0, 0]);
    expect(score.error).toBeCloseTo(7.7, 12);
    expect(score.fitness).toBeCloseTo(-7.7, 12);
    expect(score.solved).toBe(false);
  });

  test('solved means every point within 0.01', () => {
    const flat = cgpShape(setup('sextic', 1, 1));
    // y = 1 − 1 = 0 misses the sextic by at most 0.1481 (at x = ±0.6), so it is not solved although it looks flat
    const score = scoreProgram(flat, [1, 1, 1, 2]);
    expect(score.outputs.every((r) => r[0] === 0)).toBe(true);
    expect(score.solved).toBe(false);
  });

  test('one point off is enough to be unsolved, however small the whole error', () => {
    const five = cgpShape(setup('quadratic', 1, 5));
    // x² + x plus (1 − 1) ÷ x, which is 0 everywhere except at x = 0, where the protected division gives 1
    const genes = build(five, { 2: ['×', 0, 0], 3: ['+', 2, 0], 4: ['−', 1, 1], 5: ['÷', 4, 0], 6: ['+', 3, 5] }, [6]);
    expect(scoreProgram(five, genes).error).toBeCloseTo(1, 12);
    expect(scoreProgram(five, genes).solved).toBe(false);
  });

  test('a point never counts more than 1000, so an overflow still leaves a finite error', () => {
    const tall = cgpShape(setup('quadratic', 1, 10));
    // n2 = 1 ÷ x, then each node squares the one before: at x = 0.1 that is 10^512, which overflows
    const nodes: Record<number, [string, number, number]> = { 2: ['÷', 1, 0] };
    for (let address = 3; address <= 11; address++) nodes[address] = ['×', address - 1, address - 1];
    const huge = scoreProgram(tall, build(tall, nodes, [11]));
    expect(huge.outputs[11]![0]).toBe(Infinity);
    // 18 points are capped; at x = −1, 0 and 1 the program gives 1, each 1 from the target
    expect(huge.error).toBe(18_003);
    expect(huge.fitness).toBe(-18_003);
    expect(huge.solved).toBe(false);
  });

  test.each([
    ['quadratic', { 2: ['×', 0, 0], 5: ['+', 2, 0] }, [5]],
    ['quartic', { 2: ['×', 0, 0], 5: ['+', 2, 0], 6: ['+', 2, 1], 8: ['×', 5, 6] }, [8]],
    ['sextic', { 2: ['×', 0, 0], 5: ['×', 2, 0], 8: ['−', 5, 0], 11: ['×', 8, 8] }, [11]],
    ['half-adder', { 2: ['XOR', 0, 1], 3: ['AND', 0, 1] }, [2, 3]],
    ['parity', { 3: ['XOR', 0, 1], 6: ['XOR', 3, 2], 9: ['NOR', 6, 6] }, [9]],
    ['full-adder', { 3: ['XOR', 0, 1], 4: ['AND', 0, 1], 6: ['XOR', 3, 2], 7: ['AND', 3, 2], 9: ['OR', 4, 7] }, [6, 9]],
  ] as const)('%s can be solved on the default grid', (id, nodes, outs) => {
    const grid = cgpShape(setup(id));
    const genes = build(grid, nodes as unknown as Record<number, [string, number, number]>, [...outs]);
    expect(checkCgpGenes(grid, genes)).toEqual([]);
    expect(scoreProgram(grid, genes).solved).toBe(true);
    expect(scoreProgram(grid, genes).error).toBeLessThan(1e-9);
  });
});

describe('the setup', () => {
  test('a good setup has nothing to say', () => {
    expect(validateCgpSetup(setup('quartic'))).toEqual([]);
    expect(validateCgpSetup(setup('full-adder', 5, 10, false))).toEqual([]);
  });

  test('every problem is named, together', () => {
    expect(validateCgpSetup({ task: 'chess', rows: 0, cols: 11, xor: 'no' })).toEqual([
      'The task must be one of "quadratic", "quartic", "sextic", "half-adder", "parity", "full-adder".',
      'Rows must be a whole number from 1 to 5.',
      'Columns must be a whole number from 1 to 10.',
      'XOR must be true or false.',
    ]);
    expect(validateCgpSetup({ task: 'quartic', rows: 2.5, cols: 6, xor: true })).toEqual(['Rows must be a whole number from 1 to 5.']);
    expect(validateCgpSetup(null)).toEqual(['The setup must be an object with a task, rows, columns and XOR.']);
    expect(validateCgpSetup({ task: 'quartic', rows: 3, cols: 6, xor: true, extra: 1 })).toEqual(['The setup has an unknown key "extra".']);
  });
});
