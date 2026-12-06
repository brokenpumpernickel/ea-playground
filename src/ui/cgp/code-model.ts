import { nodesInUse, outputAddresses, type Chromosome, type CgpShape } from '../../engine';
import { lineOf, nameOf } from './lines';

/** The program written out, line by line, with what differs from the parent. Only nodes in use are part of it. */

export type CodeMark = '' | 'added' | 'removed' | 'changed';
export interface CodeLine {
  readonly key: string;
  readonly text: string;
  readonly mark: CodeMark;
}
export interface CodeModel {
  readonly lines: readonly CodeLine[];
  /** How many lines differ, in words; empty without a parent to compare with. */
  readonly note: string;
}

export function codeModel(shape: CgpShape, genes: Chromosome, base: Chromosome | null): CodeModel {
  const used = nodesInUse(shape, genes);
  const usedBefore = base ? nodesInUse(shape, base) : used;
  const lines: CodeLine[] = [];
  for (let node = 0; node < shape.nodes; node++) {
    const key = `n${node}`;
    if (used[node]) {
      const text = lineOf(shape, genes, node);
      const mark: CodeMark = !base ? '' : !usedBefore[node] ? 'added' : lineOf(shape, base, node) !== text ? 'changed' : '';
      lines.push({ key, text, mark });
    } else if (base && usedBefore[node]) lines.push({ key, text: lineOf(shape, base, node), mark: 'removed' });
  }
  const before = base ? outputAddresses(shape, base) : null;
  outputAddresses(shape, genes).forEach((address, k) => {
    lines.push({ key: `o${k}`, text: `${shape.task.outputs[k]} = ${nameOf(shape, address)}`, mark: before && before[k] !== address ? 'changed' : '' });
  });
  const differing = lines.filter((line) => line.mark !== '').length;
  const note = !base ? '' : differing === 0 ? 'same program as the parent before' : `${differing} ${differing === 1 ? 'line differs' : 'lines differ'} from the parent before`;
  return { lines, note };
}
