import type { Chromosome } from '../chromosome';

/**
 * Cartesian genetic programming: a program is a grid of nodes, and its genotype is a string of whole numbers, three per
 * node (a function and two connections) followed by one address per program output. Addresses number the program inputs
 * first, from 0, then the nodes column by column. A node connects to the inputs and to nodes of any earlier column, so a
 * program has no cycles and the nodes can be computed in order. Only the nodes an output depends on are **in use**.
 */

export type CgpFunctionName = 'add' | 'sub' | 'mul' | 'div' | 'and' | 'or' | 'xor' | 'nand' | 'nor';

export interface CgpFunction {
  readonly name: CgpFunctionName;
  /** How the node is labelled. */
  readonly symbol: string;
  readonly apply: (a: number, b: number) => number;
}

/** Division by almost nothing gives 1, so that a program always has a value ("protected division"). */
export const protectedDivisor = 1e-6;
/** One point of a curve never counts more than this, so that an error is always a finite number. */
export const pointErrorCap = 1000;
/** A curve is solved when every point is within this of its target. */
export const curveTolerance = 0.01;
/** Two errors are the same when they differ by less than this. */
export const errorTolerance = 1e-9;

const fn = (name: CgpFunctionName, symbol: string, apply: CgpFunction['apply']): CgpFunction => ({ name, symbol, apply });

export const cgpFunctions: Readonly<Record<CgpFunctionName, CgpFunction>> = {
  add: fn('add', '+', (a, b) => a + b),
  sub: fn('sub', '−', (a, b) => a - b),
  mul: fn('mul', '×', (a, b) => a * b),
  div: fn('div', '÷', (a, b) => (Math.abs(b) < protectedDivisor ? 1 : a / b)),
  and: fn('and', 'AND', (a, b) => a & b),
  or: fn('or', 'OR', (a, b) => a | b),
  xor: fn('xor', 'XOR', (a, b) => a ^ b),
  nand: fn('nand', 'NAND', (a, b) => 1 - (a & b)),
  nor: fn('nor', 'NOR', (a, b) => 1 - (a | b)),
};

export const cgpTaskIds = ['quadratic', 'quartic', 'sextic', 'half-adder', 'parity', 'full-adder'] as const;
export type CgpTaskId = (typeof cgpTaskIds)[number];

export interface CgpTask {
  readonly id: CgpTaskId;
  /** For a curve, its formula; for a circuit, its name. */
  readonly name: string;
  readonly kind: 'curve' | 'circuit';
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
  /** The functions a node may have; a function gene is a position here. */
  readonly functions: readonly CgpFunction[];
  /** The values of the inputs, case by case. */
  readonly cases: readonly (readonly number[])[];
  /** The wanted values of the outputs, case by case. */
  readonly targets: readonly (readonly number[])[];
}

/** The points of a curve: 21, evenly spaced on −1 … 1. */
export const curvePoints: readonly number[] = Array.from({ length: 21 }, (_, i) => (i - 10) / 10);
const arithmetic = [cgpFunctions.add, cgpFunctions.sub, cgpFunctions.mul, cgpFunctions.div];
const gates = [cgpFunctions.and, cgpFunctions.or, cgpFunctions.xor, cgpFunctions.nand, cgpFunctions.nor];

const curve = (id: CgpTaskId, name: string, target: (x: number) => number): CgpTask => ({
  id,
  name,
  kind: 'curve',
  inputs: ['x', '1'],
  outputs: ['y'],
  functions: arithmetic,
  cases: curvePoints.map((x) => [x, 1]),
  targets: curvePoints.map((x) => [target(x)]),
});

const bitRows = (n: number): number[][] => Array.from({ length: 1 << n }, (_, row) => Array.from({ length: n }, (_, k) => (row >> (n - 1 - k)) & 1));

const circuit = (id: CgpTaskId, name: string, inputs: string[], outputs: string[], target: (bits: number[]) => number[]): CgpTask => ({
  id,
  name,
  kind: 'circuit',
  inputs,
  outputs,
  functions: gates,
  cases: bitRows(inputs.length),
  targets: bitRows(inputs.length).map(target),
});

const tasks: Readonly<Record<CgpTaskId, CgpTask>> = {
  quadratic: curve('quadratic', 'x² + x', (x) => x * x + x),
  quartic: curve('quartic', 'x⁴ + x³ + x² + x', (x) => x ** 4 + x ** 3 + x ** 2 + x),
  sextic: curve('sextic', 'x⁶ − 2x⁴ + x²', (x) => x ** 6 - 2 * x ** 4 + x ** 2),
  'half-adder': circuit('half-adder', 'Half adder', ['a', 'b'], ['sum', 'carry'], ([a, b]) => [a! ^ b!, a! & b!]),
  parity: circuit('parity', '3-bit even parity', ['a', 'b', 'c'], ['even'], ([a, b, c]) => [1 - (a! ^ b! ^ c!)]),
  'full-adder': circuit('full-adder', 'Full adder', ['a', 'b', 'c'], ['sum', 'carry'], ([a, b, c]) => [a! ^ b! ^ c!, (a! & b!) | (a! & c!) | (b! & c!)]),
};

/** A task; with `xor: false`, a circuit without the XOR gate. */
export function cgpTask(id: CgpTaskId, options: { readonly xor?: boolean } = {}): CgpTask {
  const task = tasks[id];
  if (options.xor !== false || task.kind !== 'circuit') return task;
  return { ...task, functions: task.functions.filter((f) => f.name !== 'xor') };
}

/** What can only change by a reset. */
export interface CgpSetup {
  readonly task: CgpTaskId;
  readonly rows: number;
  readonly cols: number;
  /** Whether circuits may use XOR (a curve ignores it). */
  readonly xor: boolean;
}

export const cgpLimits = { minRows: 1, maxRows: 5, minCols: 1, maxCols: 10, minChildren: 1, maxChildren: 8, generationLimit: 2000 } as const;

const isWhole = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Everything that is wrong with a setup, in words. It may be anything: it can come from a link. */
export function validateCgpSetup(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['The setup must be an object with a task, rows, columns and XOR.'];
  const setup = value as Record<string, unknown>;
  const problems = Object.keys(setup)
    .filter((key) => !['task', 'rows', 'cols', 'xor'].includes(key))
    .map((key) => `The setup has an unknown key "${key}".`);
  if (!(cgpTaskIds as readonly unknown[]).includes(setup.task)) problems.push(`The task must be one of ${cgpTaskIds.map((id) => `"${id}"`).join(', ')}.`);
  if (!isWhole(setup.rows, cgpLimits.minRows, cgpLimits.maxRows)) problems.push(`Rows must be a whole number from ${cgpLimits.minRows} to ${cgpLimits.maxRows}.`);
  if (!isWhole(setup.cols, cgpLimits.minCols, cgpLimits.maxCols)) problems.push(`Columns must be a whole number from ${cgpLimits.minCols} to ${cgpLimits.maxCols}.`);
  if (typeof setup.xor !== 'boolean') problems.push('XOR must be true or false.');
  return problems;
}

/** A setup with its task looked up and its sizes counted. */
export interface CgpShape {
  readonly task: CgpTask;
  readonly rows: number;
  readonly cols: number;
  /** How many nodes the grid has. */
  readonly nodes: number;
  /** How many genes a genotype has. */
  readonly length: number;
}

export function cgpShape(setup: CgpSetup): CgpShape {
  const found = validateCgpSetup(setup);
  if (found.length > 0) throw new Error(found.join(' '));
  const task = cgpTask(setup.task, { xor: setup.xor });
  const nodes = setup.rows * setup.cols;
  return { task, rows: setup.rows, cols: setup.cols, nodes, length: 3 * nodes + task.outputs.length };
}

/** What one gene says: a node's function, one of its two connections, or where an output is taken from. */
export type CgpGeneInfo =
  | { readonly kind: 'function'; readonly node: number }
  | { readonly kind: 'input'; readonly node: number; readonly port: 'a' | 'b' }
  | { readonly kind: 'output'; readonly output: number };

export function cgpGeneInfo(shape: CgpShape, gene: number): CgpGeneInfo {
  if (gene >= 3 * shape.nodes) return { kind: 'output', output: gene - 3 * shape.nodes };
  const node = Math.floor(gene / 3);
  const part = gene % 3;
  return part === 0 ? { kind: 'function', node } : { kind: 'input', node, port: part === 1 ? 'a' : 'b' };
}

/** How many values a gene can take: they are 0 up to this, not including it. */
export function validValues(shape: CgpShape, gene: number): number {
  const info = cgpGeneInfo(shape, gene);
  const inputs = shape.task.inputs.length;
  if (info.kind === 'function') return shape.task.functions.length;
  if (info.kind === 'output') return inputs + shape.nodes;
  return inputs + Math.floor(info.node / shape.rows) * shape.rows;
}

export function checkCgpGenes(shape: CgpShape, genes: Chromosome): string[] {
  if (genes.length !== shape.length) return [`A genotype of this grid has ${shape.length} genes, not ${genes.length}.`];
  return genes.flatMap((value, gene) => {
    const k = validValues(shape, gene);
    return Number.isInteger(value) && value >= 0 && value < k ? [] : [`Gene ${gene + 1} is ${value}; it must be a whole number from 0 to ${k - 1}.`];
  });
}

export interface CgpNode {
  readonly fn: number;
  readonly a: number;
  readonly b: number;
}

/** Node `node` (0-based, column by column); its address is the number of inputs plus `node`. */
export const nodeAt = (_shape: CgpShape, genes: Chromosome, node: number): CgpNode => ({ fn: genes[3 * node]!, a: genes[3 * node + 1]!, b: genes[3 * node + 2]! });

export const outputAddresses = (shape: CgpShape, genes: Chromosome): number[] => genes.slice(3 * shape.nodes);

/** For every node, whether some output depends on it. */
export function nodesInUse(shape: CgpShape, genes: Chromosome): boolean[] {
  const inputs = shape.task.inputs.length;
  const used = new Array<boolean>(shape.nodes).fill(false);
  for (const address of outputAddresses(shape, genes)) if (address >= inputs) used[address - inputs] = true;
  // connections only reach earlier columns, so one pass from the last node backwards finds everything
  for (let node = shape.nodes - 1; node >= 0; node--) {
    if (!used[node]) continue;
    const { a, b } = nodeAt(shape, genes, node);
    if (a >= inputs) used[a - inputs] = true;
    if (b >= inputs) used[b - inputs] = true;
  }
  return used;
}

/** The values of the outputs, case by case. */
export function runProgram(shape: CgpShape, genes: Chromosome): number[][] {
  const { task } = shape;
  const inputs = task.inputs.length;
  const used = nodesInUse(shape, genes);
  const outs = outputAddresses(shape, genes);
  return task.cases.map((values) => {
    const at = [...values];
    for (let node = 0; node < shape.nodes; node++) {
      if (!used[node]) continue;
      const { fn, a, b } = nodeAt(shape, genes, node);
      at[inputs + node] = task.functions[fn]!.apply(at[a]!, at[b]!);
    }
    return outs.map((address) => at[address]!);
  });
}

export interface CgpScore {
  /** Lower is better: the summed differences of a curve, the number of wrong bits of a circuit. */
  readonly error: number;
  /** The maximised quantity: the negative of the error. */
  readonly fitness: number;
  readonly solved: boolean;
}

export function scoreProgram(shape: CgpShape, genes: Chromosome): CgpScore & { readonly outputs: number[][] } {
  const { task } = shape;
  const outputs = runProgram(shape, genes);
  let error = 0;
  let worst = 0;
  outputs.forEach((row, i) => {
    row.forEach((value, k) => {
      const difference = Math.abs(value - task.targets[i]![k]!);
      // written this way round so that an undefined value (NaN) is capped too
      const counted = difference <= pointErrorCap ? difference : pointErrorCap;
      error += counted;
      worst = Math.max(worst, counted);
    });
  });
  const solved = task.kind === 'curve' ? worst <= curveTolerance : error === 0;
  return { outputs, error, fitness: error === 0 ? 0 : -error, solved };
}
