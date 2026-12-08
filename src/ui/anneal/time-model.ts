import { landscapeFunctionInfo, tspInstance, type AnnealParams, type AnnealSetup, type AnnealSolution, type AnnealState, type BlockSoFar } from '../../engine';
import { count, fixed, lengthText } from './words';

/** What the panel is drawn from: the recorded blocks and where the cursor stands. */
export interface TimeInput {
  readonly state: (block: number) => AnnealState;
  /** The newest recorded block. */
  readonly last: number;
  /** The block under the cursor. */
  readonly cycle: number;
  readonly so: BlockSoFar;
  /** Whether the cursor stands at the end of its block. */
  readonly atEnd: boolean;
  /** The parameters as set: they say how much is still to come. */
  readonly params: AnnealParams;
}

type Series = readonly (readonly [moves: number, value: number])[];

export interface TimeView {
  readonly label: string;
  /** Moves at the right-hand end of the axis. */
  readonly total: number;
  readonly low: number;
  readonly high: number;
  /** The value after each block, ending at the cursor. */
  readonly now: Series;
  /** The best so far, where it can differ from the value now. */
  readonly best?: Series;
  readonly known?: { readonly value: number; readonly label: string };
  /** For each finished block, the part of its moves that ended this way: from and to in moves, bottom and top as shares. */
  readonly shares: readonly { readonly key: 'better' | 'worse' | 'stats'; readonly blocks: readonly (readonly [number, number, number, number])[] }[];
  /** Moves at the cursor. */
  readonly at: number;
  /** Moves at the end of each recorded block. */
  readonly ends: readonly number[];
  readonly pictures: readonly { readonly block: number; readonly caption: string; readonly value: string; readonly current: boolean; readonly solution: AnnealSolution }[];
}

const valueText = (setup: AnnealSetup, value: number) => (setup.problem === 'tsp' ? lengthText(value) : fixed(value, 3));

/** The count under a picture: from a million on it is shortened to fit. */
export const movesText = (moves: number): string => (moves < 1_000_000 ? `${count(moves)} moves` : `${+(moves / 1_000_000).toFixed(2)}M moves`);

function labelOf(setup: AnnealSetup): string {
  if (setup.problem === 'datasaurus') return 'average distance to the shape · lower is better';
  if (setup.problem === 'tsp') return 'length of the tour · lower is better';
  return `f where the walker stands · ${landscapeFunctionInfo[setup.function].goal === 'maximise' ? 'higher' : 'lower'} is better`;
}

export function nearestBlock(ends: readonly number[], moves: number): number {
  let block = 0;
  ends.forEach((end, k) => {
    if (Math.abs(end - moves) < Math.abs(ends[block]! - moves)) block = k;
  });
  return block;
}

export function timeView(setup: AnnealSetup, { state, last, cycle, so, atEnd, params }: TimeInput): TimeView {
  const states = Array.from({ length: last + 1 }, (_, block) => state(block));
  const limit = params.stop.generationLimit;
  const series = (of: (s: AnnealState | BlockSoFar) => number): Series => [...states.slice(0, cycle).map((s) => [s.moves, of(s)] as const), [so.moves, of(so)]];
  const now = series((s) => s.value);
  const best = setup.problem === 'datasaurus' ? undefined : series((s) => s.best.value);
  const known = setup.problem === 'tsp' ? { value: tspInstance(setup.map).optimum, label: `optimum ${valueText(setup, tspInstance(setup.map).optimum)}` } : undefined;

  const values = [...now, ...(best ?? [])].map(([, v]) => v).concat(known ? [known.value] : []);
  const low = setup.problem === 'tsp' ? Math.min(...values) : Math.min(0, ...values);
  const highest = Math.max(...values);
  // the three labels of the axis must stay different: a tour's are whole numbers, and equal lengths can differ in their last decimals
  const high = setup.problem === 'tsp' ? Math.max(highest, low + 2) : highest > low + 1e-9 ? highest : low + 1;

  const finished = atEnd ? cycle : cycle - 1;
  const keys = setup.problem === 'datasaurus' ? (['better', 'worse', 'stats'] as const) : (['better', 'worse'] as const);
  const shares = keys.map((key) => ({ key, blocks: [] as [number, number, number, number][] }));
  for (let block = 1; block <= finished; block++) {
    const { tally, moves } = states[block]!;
    const parts = { better: tally.better, worse: tally.equal + tally.worse, stats: tally.stats };
    const size = parts.better + parts.worse + parts.stats + tally.refused;
    let below = 0;
    for (const share of shares) {
      share.blocks.push([states[block - 1]!.moves, moves, below / size, (below + parts[share.key]) / size]);
      below += parts[share.key];
    }
  }

  const marks = [0, 0.1, 0.25, 0.5].map((part) => Math.round(part * limit)).filter((block) => block < last);
  const pictures = [...new Set([...marks, last])].map((block) => {
    const current = block === cycle;
    const of = current ? so : states[block]!;
    return { block, caption: movesText(of.moves), value: valueText(setup, of.value), current, solution: of.solution };
  });

  const ends = states.map((s) => s.moves);
  return {
    label: labelOf(setup),
    total: ends[last]! + Math.max(0, limit - last) * params.movesPerBlock,
    low,
    high,
    now,
    ...(best ? { best } : {}),
    ...(known ? { known } : {}),
    shares,
    at: so.moves,
    ends,
    pictures,
  };
}
