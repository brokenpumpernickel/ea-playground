import { nodeAt, nodesInUse, outputAddresses, type Chromosome, type CgpShape } from '../../engine';
import { lineOf, symbolOf } from './lines';

/** The program graph as boxes and wires in a fixed 1200 × 316 picture, with what differs from the parent. */

export const graphWidth = 1200;
export const graphHeight = 316;

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export interface GraphNode extends Box {
  /** 0-based, column by column. */
  readonly node: number;
  readonly address: number;
  readonly symbol: string;
  /** The size of the function's name, and how far below the middle it sits, clear of the address in the corner. */
  readonly labelSize: number;
  readonly labelDy: number;
  readonly line: string;
  readonly used: boolean;
  /** One of its three genes differs from the parent's. */
  readonly changed: boolean;
  /** In use here and not in the parent, and the other way round. */
  readonly joined: boolean;
  readonly left: boolean;
}
export type WireKind = 'used' | 'idle' | 'new' | 'removed';
export interface GraphWire {
  readonly key: string;
  /** The address it comes from. */
  readonly from: number;
  /** "n5" for a node, "o0" for the first output. */
  readonly to: string;
  /** The node it goes into (0-based), or null for an output. */
  readonly into: number | null;
  readonly kind: WireKind;
  readonly d: string;
  /** Its middle, for the ✕ of a removed wire. */
  readonly mx: number;
  readonly my: number;
}
export interface GraphModel {
  readonly width: number;
  readonly height: number;
  readonly inputs: readonly (Box & { readonly name: string })[];
  readonly nodes: readonly GraphNode[];
  readonly outputs: readonly (Box & { readonly name: string; readonly address: number; readonly changed: boolean })[];
  /** Back to front: unused, removed, in use, new. */
  readonly wires: readonly GraphWire[];
  readonly inUse: number;
}

const order: Record<WireKind, number> = { idle: 0, removed: 1, used: 2, new: 3 };

/** A low box (five rows) has no room for a large name under its address, so the name is smaller and lower. */
function label(symbol: string, w: number, h: number) {
  const size = symbol.length > 1 ? Math.min(22, w / 3.2) : Math.min(34, h * 0.6);
  return h < 52 ? { labelSize: Math.min(size, h * 0.44), labelDy: 6 } : { labelSize: size, labelDy: 2 };
}

export function graphModel(shape: CgpShape, genes: Chromosome, base: Chromosome | null, options: { readonly unused?: boolean } = {}): GraphModel {
  const inputCount = shape.task.inputs.length;
  const used = nodesInUse(shape, genes);
  const usedBefore = base ? nodesInUse(shape, base) : used;
  const colW = 960 / shape.cols;
  const rowH = graphHeight / shape.rows;
  // a single long row: neighbours sit at different heights, so long wires can be told apart and nodes can be wider
  const zigzag = shape.rows === 1 && shape.cols > 6;
  const w = Math.min(96, zigzag ? 2 * colW - 26 : colW - 26);
  const h = Math.min(72, rowH - 22, w * 0.9);

  const inputs = shape.task.inputs.map((name, k) => ({ name, x: 46, y: (graphHeight / inputCount) * (k + 0.5), w: 56, h: 48 }));
  const nodes: GraphNode[] = Array.from({ length: shape.nodes }, (_, node) => {
    const column = Math.floor(node / shape.rows);
    const gene = nodeAt(shape, genes, node);
    const old = base ? nodeAt(shape, base, node) : gene;
    return {
      node,
      address: inputCount + node,
      symbol: symbolOf(shape, genes, node),
      ...label(symbolOf(shape, genes, node), w, h),
      line: lineOf(shape, genes, node),
      used: used[node]!,
      changed: gene.fn !== old.fn || gene.a !== old.a || gene.b !== old.b,
      joined: used[node]! && !usedBefore[node],
      left: !used[node] && usedBefore[node]!,
      x: 130 + colW * (column + 0.5),
      y: rowH * ((node % shape.rows) + 0.5) + (zigzag ? (column % 2 ? 56 : -56) : 0),
      w,
      h,
    };
  });
  const was = base ? outputAddresses(shape, base) : null;
  const addresses = outputAddresses(shape, genes);
  const outputs = shape.task.outputs.map((name, k) => ({
    name,
    address: addresses[k]!,
    changed: was !== null && was[k] !== addresses[k],
    x: graphWidth - 44,
    y: (graphHeight / shape.task.outputs.length) * (k + 0.5),
    w: 68,
    h: 48,
  }));

  const boxOf = (address: number): Box => (address < inputCount ? inputs[address]! : nodes[address - inputCount]!);
  const wires: GraphWire[] = [];
  const wire = (from: number, target: Box, port: number, to: string, into: number | null, kind: WireKind, slot: string) => {
    const source = boxOf(from);
    const x1 = source.x + source.w / 2;
    const y1 = source.y;
    const x2 = target.x - target.w / 2;
    const y2 = target.y + port;
    // a long level wire bows out of the way of the nodes it passes
    const bend = target.x - source.x > colW * 1.6 && Math.abs(target.y - source.y) < 20 ? (source.y < graphHeight / 2 ? -30 : 30) : 0;
    const dx = Math.max(36, (x2 - x1) * 0.45);
    wires.push({
      key: `${to}.${slot}.${from}.${kind}`,
      from,
      to,
      into,
      kind,
      d: `M${x1},${y1} C${x1 + dx},${y1 + bend} ${x2 - dx},${y2 + bend} ${x2},${y2}`,
      mx: (x1 + x2) / 2,
      my: (y1 + y2) / 2 + bend * 0.75,
    });
  };

  for (const node of nodes) {
    const now = nodeAt(shape, genes, node.node);
    const old = base ? nodeAt(shape, base, node.node) : now;
    (['a', 'b'] as const).forEach((port, k) => {
      const at = k === 0 ? -node.h / 4 : node.h / 4;
      const to = `n${node.address}`;
      const isNew = old[port] !== now[port];
      if (node.used) wire(now[port], node, at, to, node.node, isNew ? 'new' : 'used', port);
      else if (options.unused) wire(now[port], node, at, to, node.node, isNew ? 'new' : 'idle', port);
      // what the parent's program had and this one has not: a rewired connection, or all the wiring of a node that
      // dropped out. A node the parent did not use had no connections in its program, so it loses none
      if (usedBefore[node.node] && (isNew || node.left)) wire(old[port], node, at, to, node.node, 'removed', port);
    });
  }
  outputs.forEach((output, k) => {
    wire(output.address, output, 0, `o${k}`, null, output.changed ? 'new' : 'used', 'out');
    if (output.changed) wire(was![k]!, output, 0, `o${k}`, null, 'removed', 'out');
  });
  wires.sort((p, q) => order[p.kind] - order[q.kind]);

  return { width: graphWidth, height: graphHeight, inputs, nodes, outputs, wires, inUse: used.filter(Boolean).length };
}

/** A node as one sentence, for those who cannot see the picture. */
export function nodeSentence(node: GraphNode): string {
  return [node.line, node.used ? 'in use' : 'not in use', ...(node.changed ? ['genes changed'] : []), ...(node.joined ? ['now part of the program'] : []), ...(node.left ? ['dropped from the program'] : [])].join(', ');
}
