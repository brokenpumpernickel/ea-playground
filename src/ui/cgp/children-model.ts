import { cgpGeneInfo, type CgpEvent, type CgpShape, type CgpState, type CgpVerdict, type Chromosome } from '../../engine';
import type { View } from '../../run';
import { errorNumber, errorText } from './lines';
import type { CgpRun } from './session.svelte';

/** The children of the generation at the cursor, and the sentence that says what the last micro-step did. */

type CgpView = View<CgpState, CgpEvent>;
type Of<S extends CgpEvent['stage']> = Extract<CgpEvent, { stage: S }>;
const of = <S extends CgpEvent['stage']>(events: readonly CgpEvent[], stage: S): Of<S>[] => events.filter((e): e is Of<S> => e.stage === stage);

/** A verdict on a card (`text`, short enough for the badge) and as it is said in full (`said`). */
export const verdictWords: Record<CgpVerdict, { readonly mark: string; readonly text: string; readonly said: string }> = {
  better: { mark: '▲', text: 'better', said: 'better' },
  equal: { mark: '≈', text: 'same error', said: 'new program, same error' },
  silent: { mark: '=', text: 'same program', said: 'same program' },
  worse: { mark: '▼', text: 'worse', said: 'worse' },
};

export interface ChildCard {
  /** From 1. */
  readonly number: number;
  readonly state: 'not-made' | 'made' | 'scored';
  readonly genes?: Chromosome;
  /** How many genes differ from the parent's. */
  readonly changed?: number;
  readonly error?: string;
  readonly verdict?: CgpVerdict;
  /** This is the program the rest of the screen shows. */
  readonly viewing: boolean;
  /** It took the parent's place. */
  readonly wins: boolean;
  readonly label: string;
}
export interface Children {
  readonly title: string;
  /** What the children are compared with. */
  readonly from: string;
  readonly base: Chromosome | null;
  readonly cards: readonly ChildCard[];
}

export function childCards(shape: CgpShape, run: CgpRun, view: CgpView, viewing: number | null): Children {
  const generation = view.position.cycle;
  const count = generation === 0 ? run.parameters.children : of(run.events(generation), 'mutation').length;
  const made = of(view.events, 'mutation');
  const scored = of(view.events, 'evaluation');
  const [selection] = of(view.events, 'selection');
  const cards = Array.from({ length: count }, (_, k): ChildCard => {
    const number = k + 1;
    const mutation = made[k];
    if (!mutation) return { number, state: 'not-made', viewing: false, wins: false, label: `Child ${number}: not made yet` };
    const evaluation = scored.find((e) => e.child === number);
    const changed = mutation.changes.length;
    const wins = selection !== undefined && selection.accepted && selection.chosen === number;
    const genes = `${changed} ${changed === 1 ? 'gene' : 'genes'} changed`;
    const base = { number, genes: mutation.after, changed, viewing: viewing === number, wins };
    if (!evaluation) return { ...base, state: 'made', label: `Child ${number}: ${genes}, not evaluated yet` };
    const error = errorText(shape, evaluation.individual.error);
    return { ...base, state: 'scored', error, verdict: evaluation.verdict, label: `Child ${number}: ${genes}, ${error}, ${verdictWords[evaluation.verdict].said}${wins ? ', takes the parent’s place' : ''}` };
  });
  return {
    title: generation === 0 ? 'Children' : `Children of generation ${generation}`,
    from: generation === 0 ? '' : `parent: ${errorText(shape, view.before!.parent.error)}`,
    base: view.before?.parent.genes ?? null,
    cards,
  };
}

export interface Narration {
  readonly label: string;
  readonly text: string;
}

const joined = (numbers: readonly number[]) => `${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)}`;

/** One changed gene, in words: "node 8’s function ÷ → ×". */
function changeText(shape: CgpShape, change: Of<'mutation'>['changes'][number]): string {
  const info = cgpGeneInfo(shape, change.gene);
  if (info.kind === 'output') return `output ${shape.task.outputs[info.output]} ${change.from} → ${change.to}`;
  const address = shape.task.inputs.length + info.node;
  if (info.kind === 'function') return `node ${address}’s function ${shape.task.functions[change.from]!.symbol} → ${shape.task.functions[change.to]!.symbol}`;
  return `node ${address}’s ${info.port === 'a' ? 'first' : 'second'} connection ${change.from} → ${change.to}`;
}

export function narration(shape: CgpShape, run: CgpRun, view: CgpView): Narration {
  const generation = view.position.cycle;
  if (generation === 0) {
    const n = run.parameters.children;
    return { label: 'Start', text: `A random program, ${errorText(shape, view.after.parent.error)}. Each generation makes ${n} mutated ${n === 1 ? 'copy' : 'copies'} of it, and the best may take its place.` };
  }
  // the settings this generation was made with
  const params = run.snapshot(generation).params;
  const parentError = view.before!.parent.error;
  const micro = view.position.micro;

  if (view.stage === 'mutation') {
    const label = 'Mutation';
    const children = of(run.events(generation), 'mutation').length;
    if (micro === 0) {
      if (!params.mutation.enabled) return { label, text: 'Mutation is switched off: every child will be an exact copy of the parent.' };
      return { label, text: `${children} ${children === 1 ? 'child' : 'children'} will be copied from the parent. Each of the ${shape.length} genes of a copy mutates with probability ${params.mutation.probability}.` };
    }
    const e = of(view.events, 'mutation')[micro - 1]!;
    if (e.decision === 'bypassed') return { label, text: `Child ${micro} is an exact copy of the parent: mutation is switched off.` };
    if (e.decision === 'unchanged') return { label, text: `Child ${micro} is an exact copy of the parent: none of its ${shape.length} draws fell below ${e.threshold}.` };
    const listed = e.changes.slice(0, 3).map((c) => changeText(shape, c)).join(', ');
    const more = e.changes.length > 3 ? ` and ${e.changes.length - 3} more` : '';
    return { label, text: `Child ${micro} is a copy of the parent with ${e.changes.length} of ${shape.length} genes changed: ${listed}${more}.` };
  }

  if (view.stage === 'evaluation') {
    const label = 'Evaluation';
    if (micro === 0) {
      const cases = shape.task.kind === 'curve' ? `at all ${shape.task.cases.length} points` : `on all ${shape.task.cases.length} rows of the truth table`;
      return { label, text: `Each child’s program is run ${cases} and compared with the parent’s ${errorText(shape, parentError)}.` };
    }
    const e = of(view.events, 'evaluation')[micro - 1]!;
    const copy = of(view.events, 'mutation')[micro - 1]!.changes.length === 0;
    const how = copy
      ? 'it is an exact copy of the parent'
      : {
          better: `better than the parent’s ${errorNumber(shape, parentError)}`,
          worse: `worse than the parent’s ${errorNumber(shape, parentError)}`,
          equal: 'the same as the parent’s, from a different program',
          silent: 'only genes of unused nodes changed, so it is the same program as the parent',
        }[e.verdict];
    return { label, text: `Child ${micro} has ${errorText(shape, e.individual.error)}: ${how}.` };
  }

  const label = 'Selection';
  const [selection] = of(view.events, 'selection');
  if (!selection) return { label, text: `The best child may replace the parent: ${params.acceptEqual ? 'if it is better, or equally good' : 'only if it is better'}.` };
  const winner = of(view.events, 'evaluation')[selection.chosen - 1]!;
  const error = errorText(shape, winner.individual.error);
  const tie = selection.draw === undefined ? '' : `Children ${joined(selection.best)} tie for best; a draw picks child ${selection.chosen}. `;
  const solved = view.after.parent.solved ? ` Solved: ${shape.task.kind === 'curve' ? 'every point is within 0.01 of the target' : 'every bit is right'}.` : '';
  const outcome = {
    better: () => `Child ${selection.chosen} is better (${error} against ${errorNumber(shape, parentError)}) and replaces the parent.`,
    equal: () =>
      winner.verdict === 'silent'
        ? `Child ${selection.chosen} is as good as the parent (${error}) and replaces it. The program is the same; only genes of unused nodes differ now (neutral drift).`
        : `Child ${selection.chosen} is as good as the parent (${error}) and replaces it: a different program with the same error.`,
    'equal-refused': () => `The best child, ${selection.chosen}, is only as good as the parent (${error}), and equally good children are not accepted: the parent is kept.`,
    worse: () => `The best child, ${selection.chosen}, has ${error}, worse than the parent’s ${errorNumber(shape, parentError)}: the parent is kept.`,
  }[selection.reason]();
  return { label, text: `${tie}${outcome}${solved}` };
}
