import { nodeAt, nodesInUse, outputAddresses, type Chromosome, type CgpShape } from '../../engine';

/** A program as a small picture: a square for each node, the wiring in use, the changed nodes marked. */
export interface Thumb {
  readonly width: number;
  readonly height: number;
  /** The side of a node's square. */
  readonly size: number;
  readonly nodes: readonly { readonly x: number; readonly y: number; readonly used: boolean; readonly changed: boolean }[];
  readonly dots: readonly { readonly x: number; readonly y: number }[];
  readonly lines: readonly string[];
}

export function thumbModel(shape: CgpShape, genes: Chromosome, base: Chromosome | null, width: number, height: number): Thumb {
  const inputs = shape.task.inputs.length;
  const outputs = outputAddresses(shape, genes);
  const colW = (width - 30) / shape.cols;
  const used = nodesInUse(shape, genes);
  const inputAt = (k: number) => ({ x: 6, y: (height / inputs) * (k + 0.5) });
  const nodePlace = (node: number) => ({ x: 18 + colW * (Math.floor(node / shape.rows) + 0.5), y: (height / shape.rows) * ((node % shape.rows) + 0.5) });
  const placeOf = (address: number) => (address < inputs ? inputAt(address) : nodePlace(address - inputs));
  const outputAt = (k: number) => ({ x: width - 5, y: (height / outputs.length) * (k + 0.5) });
  const line = (p: { x: number; y: number }, q: { x: number; y: number }) => `M${p.x.toFixed(1)},${p.y.toFixed(1)}L${q.x.toFixed(1)},${q.y.toFixed(1)}`;

  const lines: string[] = [];
  const nodes = Array.from({ length: shape.nodes }, (_, node) => {
    const now = nodeAt(shape, genes, node);
    const old = base ? nodeAt(shape, base, node) : now;
    if (used[node]) lines.push(line(placeOf(now.a), nodePlace(node)), line(placeOf(now.b), nodePlace(node)));
    return { ...nodePlace(node), used: used[node]!, changed: now.fn !== old.fn || now.a !== old.a || now.b !== old.b };
  });
  outputs.forEach((address, k) => lines.push(line(placeOf(address), outputAt(k))));
  return {
    width,
    height,
    size: Math.max(4, Math.min(11, colW - 2, height / shape.rows - 4)),
    nodes,
    dots: [...shape.task.inputs.map((_, k) => inputAt(k)), ...outputs.map((_, k) => outputAt(k))],
    lines,
  };
}
