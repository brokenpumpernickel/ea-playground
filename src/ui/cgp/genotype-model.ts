import { nodeAt, nodesInUse, outputAddresses, type Chromosome, type CgpShape } from '../../engine';
import { symbolOf } from './lines';

/** The genotype as it is read: three genes per node, then one per output, with what differs from the parent. */

export interface Gene {
  readonly text: string;
  /** What the parent had, when it differs. */
  readonly was?: string;
}
export interface GeneGroup {
  readonly key: string;
  /** The node's address, or the output's name. */
  readonly header: string;
  /** 0-based; null for an output. */
  readonly node: number | null;
  readonly used: boolean;
  readonly cells: readonly Gene[];
  /** The whole group in words. */
  readonly label: string;
}

const gene = (text: string | number, was: string | number): Gene => (String(was) === String(text) ? { text: String(text) } : { text: String(text), was: String(was) });

export function genotypeModel(shape: CgpShape, genes: Chromosome, base: Chromosome | null): GeneGroup[] {
  const from = base ?? genes;
  const used = nodesInUse(shape, genes);
  const inputs = shape.task.inputs.length;
  const nodes = Array.from({ length: shape.nodes }, (_, node): GeneGroup => {
    const now = nodeAt(shape, genes, node);
    const old = nodeAt(shape, from, node);
    const cells = [gene(symbolOf(shape, genes, node), symbolOf(shape, from, node)), gene(now.a, old.a), gene(now.b, old.b)];
    const changes = ['function', 'first connection', 'second connection'].flatMap((what, k) => (cells[k]!.was === undefined ? [] : [`${what} was ${cells[k]!.was}`]));
    return {
      key: `n${node}`,
      header: String(inputs + node),
      node,
      used: used[node]!,
      cells,
      label: `Node ${inputs + node}: ${cells[0]!.text}, connects ${now.a} and ${now.b}, ${used[node] ? 'in use' : 'not in use'}.${changes.length ? ` Changed: ${changes.join(', ')}.` : ''}`,
    };
  });
  const before = outputAddresses(shape, from);
  const outputs = outputAddresses(shape, genes).map((address, k): GeneGroup => {
    const cell = gene(address, before[k]!);
    const name = shape.task.outputs[k]!;
    return { key: `o${k}`, header: name, node: null, used: true, cells: [cell], label: `Output ${name}: taken from address ${address}.${cell.was === undefined ? '' : ` Changed: it was ${cell.was}.`}` };
  });
  return [...nodes, ...outputs];
}
