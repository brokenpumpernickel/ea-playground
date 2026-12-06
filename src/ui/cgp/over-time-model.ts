import { errorTolerance, nodesInUse, type CgpShape, type Chromosome } from '../../engine';
import { errorNumber, nameOf } from './lines';
import type { CgpRun } from './session.svelte';

/** The parent through the generations: its error, which nodes it uses, where its genes changed, and each improvement. */

export interface Frame {
  readonly generation: number;
  readonly genes: Chromosome;
  readonly base: Chromosome | null;
  readonly error: string;
  readonly inUse: number;
  /** The newest improvement at the generation on show. */
  readonly current: boolean;
}
export interface OverTime {
  /** The last generation whose outcome has been seen. */
  readonly known: number;
  /** The generation whose parent is on show. */
  readonly shown: number;
  /** The names of the nodes that parent uses. */
  readonly shownNodes: readonly string[];
  /** How many generations the picture has room for. */
  readonly span: number;
  readonly errors: readonly number[];
  /** Where an error sits between 0 (no error) and 1 (the first parent's), on a square-root scale. */
  height(error: number): number;
  /** Stretches of generations in which a node is in use. */
  readonly runs: readonly { readonly node: number; readonly from: number; readonly to: number }[];
  /** A node whose genes differ from the parent a generation before. */
  readonly changes: readonly { readonly node: number; readonly generation: number; readonly used: boolean }[];
  readonly frames: readonly Frame[];
}

// a kept parent is the same array generation after generation, and a snapshot never changes
const uses = new WeakMap<Chromosome, readonly boolean[]>();
const usedBy = (shape: CgpShape, genes: Chromosome): readonly boolean[] => {
  let used = uses.get(genes);
  if (!used) uses.set(genes, (used = nodesInUse(shape, genes)));
  return used;
};

export function overTime(shape: CgpShape, run: CgpRun, atCycleEnd: boolean): OverTime {
  const cursor = run.cursor.cycle;
  const complete = cursor === 0 || atCycleEnd;
  // the newest generation exists as soon as the cursor enters it, but its outcome is not known until it is complete
  const known = !complete && cursor === run.lastCycle ? run.lastCycle - 1 : run.lastCycle;
  const shown = complete ? cursor : cursor - 1;

  const errors: number[] = [];
  const runs: { node: number; from: number; to: number }[] = [];
  const open: ({ node: number; from: number; to: number } | undefined)[] = new Array(shape.nodes).fill(undefined);
  const changes: { node: number; generation: number; used: boolean }[] = [];
  const frames: Frame[] = [];
  let before: Chromosome | null = null;
  for (let g = 0; g <= known; g++) {
    const parent = run.snapshot(g).state.parent;
    const used = usedBy(shape, parent.genes);
    const improved = g === 0 || parent.error < errors[g - 1]! - errorTolerance;
    errors.push(parent.error);
    for (let node = 0; node < shape.nodes; node++) {
      if (used[node]) {
        if (open[node]) open[node]!.to = g;
        else runs.push((open[node] = { node, from: g, to: g }));
      } else open[node] = undefined;
      if (before && before !== parent.genes && [0, 1, 2].some((k) => before![3 * node + k] !== parent.genes[3 * node + k])) changes.push({ node, generation: g, used: used[node]! });
    }
    if (improved) frames.push({ generation: g, genes: parent.genes, base: before, error: errorNumber(shape, parent.error), inUse: used.filter(Boolean).length, current: false });
    before = parent.genes;
  }
  const current = frames.reduce((last, frame, i) => (frame.generation <= shown ? i : last), 0);
  frames[current] = { ...frames[current]!, current: true };

  const first = errors[0] || 1;
  const shownNodes = usedBy(shape, run.snapshot(shown).state.parent.genes).flatMap((used, node) => (used ? [nameOf(shape, shape.task.inputs.length + node)] : []));
  return { known, shown, shownNodes, span: Math.max(60, known + 1), errors, height: (error) => Math.sqrt(error / first), runs, changes, frames };
}

/** The generation under a horizontal position of the plot, kept within what is known. */
export const generationAt = (x: number, gutter: number, cellWidth: number, known: number): number => Math.max(0, Math.min(known, Math.floor((x - gutter) / cellWidth)));

/** Which node rows of the activity picture are named, and where, so that the names never overlap one another or what is below. */
export function labelledNodes(nodes: number, height: number): { readonly node: number; readonly y: number }[] {
  const row = height / nodes;
  const step = Math.max(1, Math.ceil(16 / row));
  return Array.from({ length: Math.ceil(nodes / step) }, (_, k) => ({ node: k * step, y: k * step * row + 11 })).filter((label) => label.y <= height);
}
