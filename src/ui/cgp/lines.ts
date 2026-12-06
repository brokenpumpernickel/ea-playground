import { nodeAt, type Chromosome, type CgpShape } from '../../engine';

/** How the program is written: addresses by name, a node as a line of code, an error in words. */

export const nameOf = (shape: CgpShape, address: number): string => shape.task.inputs[address] ?? `n${address}`;

export const symbolOf = (shape: CgpShape, genes: Chromosome, node: number): string => shape.task.functions[nodeAt(shape, genes, node).fn]!.symbol;

/** Node `node` (0-based) as a line: "n5 = n2 × x" for a curve, "n5 = XOR(a, b)" for a circuit. */
export function lineOf(shape: CgpShape, genes: Chromosome, node: number): string {
  const { a, b } = nodeAt(shape, genes, node);
  const symbol = symbolOf(shape, genes, node);
  const name = nameOf(shape, shape.task.inputs.length + node);
  return shape.task.kind === 'curve' ? `${name} = ${nameOf(shape, a)} ${symbol} ${nameOf(shape, b)}` : `${name} = ${symbol}(${nameOf(shape, a)}, ${nameOf(shape, b)})`;
}

/** An error as a number on its own. */
export function errorNumber(shape: CgpShape, error: number): string {
  if (shape.task.kind === 'circuit') return String(error);
  if (error < 1e-9) return '0';
  if (error < 0.001) return error.toExponential(1);
  return error.toFixed(error >= 10 ? 1 : 3);
}

export function errorText(shape: CgpShape, error: number): string {
  if (shape.task.kind === 'curve') return `error ${errorNumber(shape, error)}`;
  return `${error} wrong ${error === 1 ? 'bit' : 'bits'}`;
}
