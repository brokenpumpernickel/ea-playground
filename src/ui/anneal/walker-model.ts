import { isTaken, landscapeFunctionInfo, landscapeProblem, type AnnealParams, type AnnealSetup, type AnnealState, type BlockSoFar, type LandscapeFunction, type Point, type XY } from '../../engine';
import { landscapeInfoOf, type LandscapeInfo } from '../landscape-context';
import { count, fixed } from './words';

export type LandscapeSetup = Extract<AnnealSetup, { problem: 'landscape' }>;

/** How many places the walker has stood on are drawn, and how many of its last moves are joined by a line. */
const MOST_DOTS = 2000;
const LAST_MOVES = 12;

const infos = new Map<LandscapeFunction, LandscapeInfo>();
/** The function as the app's heatmap and surface take it: their fitness is f or −f, so that higher is always better. */
export function landscapeOf(name: LandscapeFunction): LandscapeInfo {
  let info = infos.get(name);
  if (!info) {
    info = landscapeInfoOf(landscapeProblem({ function: name, representation: 'real', bitsPerVariable: 8 }));
    infos.set(name, info);
  }
  return info;
}

const place = ({ x, y }: Point) => `(${fixed(x)}, ${fixed(y)})`;

export const placeText = (setup: LandscapeSetup, { x, y }: Point): string => `x = ${fixed(x)}, y = ${fixed(y)}, f = ${fixed(landscapeFunctionInfo[setup.function].objective(x, y), 3)}`;

export interface WalkerInput {
  readonly state: (block: number) => AnnealState;
  /** The block under the cursor. */
  readonly cycle: number;
  readonly so: BlockSoFar;
  /** The parameters of that block. */
  readonly params: AnnealParams;
}

export interface WalkerView {
  readonly walker: Point;
  readonly best: Point;
  readonly proposal?: { readonly from: Point; readonly to: Point; readonly fate: 'open' | 'taken' | 'refused' };
  /** The places of its last moves, ending where it stands. */
  readonly path: readonly Point[];
  /** The places it has stood on, oldest first. */
  readonly dots: readonly Point[];
  /** One step's standard deviation, round the place the step is drawn from. */
  readonly ring: Point & { readonly sigma: number };
  readonly cards: readonly { readonly name: string; readonly value: string }[];
  readonly note: string;
  readonly sentence: string;
}

/** What is named on the two plots, the move being judged first: it has the first choice of room. */
export function namedMarks({ walker, best, proposal }: Pick<WalkerView, 'walker' | 'best' | 'proposal'>): { readonly text: string; readonly at: Point; readonly wish: 'above' | 'below' }[] {
  const onBest = walker.x === best.x && walker.y === best.y;
  return [
    ...(proposal && proposal.fate !== 'taken' ? [{ text: proposal.fate === 'open' ? 'proposed' : 'refused', at: proposal.to, wish: 'above' as const }] : []),
    { text: onBest ? 'walker · best' : 'walker', at: walker, wish: 'below' as const },
    ...(onBest ? [] : [{ text: 'best', at: best, wish: 'above' as const }]),
  ];
}

const point = ([x, y]: XY): Point => ({ x, y });
const placeOf = (solution: AnnealState['solution']): Point => {
  if (solution.kind !== 'place') throw new Error('A landscape needs a place');
  return point(solution.at);
};

export function walkerView(setup: LandscapeSetup, { state, cycle, so, params }: WalkerInput): WalkerView {
  const info = landscapeFunctionInfo[setup.function];
  const walker = placeOf(so.solution);
  const best = placeOf(so.best.solution);

  // newest first, block by block, until there are enough
  const newest: Point[] = [];
  for (let block = cycle; block >= 0 && newest.length < MOST_DOTS; block--) {
    const places: readonly XY[] = block === 0 ? [] : block === cycle ? so.visited : state(block).visited;
    for (let k = places.length - 1; k >= 0 && newest.length < MOST_DOTS; k--) newest.push(point(places[k]!));
    if (block === 0 && newest.length < MOST_DOTS) newest.push(cycle === 0 ? walker : placeOf(state(0).solution));
  }
  const dots = newest.reverse();
  const path = dots.slice(-(LAST_MOVES + 1));

  const last = so.last;
  let proposal: WalkerView['proposal'];
  if (last?.propose.proposal.kind === 'place') {
    const { from, to } = last.propose.proposal;
    proposal = { from: point(from), to: point(to), fate: !last.apply ? 'open' : isTaken(last.apply.outcome) ? 'taken' : 'refused' };
  }

  const goal = info.goal === 'maximise' ? 'large' : 'small';
  const stood = dots.length === MOST_DOTS ? `the last ${count(MOST_DOTS)} places` : `the ${count(dots.length)} ${dots.length === 1 ? 'place' : 'places'}`;
  const moves = path.length - 1;
  return {
    walker,
    best,
    ...(proposal ? { proposal } : {}),
    path,
    dots,
    ring: { ...(proposal?.from ?? walker), sigma: params.step },
    cards: [
      { name: `f where it stands (make it ${goal})`, value: fixed(so.value, 3) },
      { name: 'best so far', value: fixed(so.best.value, 3) },
      { name: 'it stands at', value: place(walker) },
    ],
    note: `Dots: ${stood} it has stood on, fainter with age. Line: its last ${moves} ${moves === 1 ? 'move' : 'moves'}. Ring: one step, σ = ${params.step}.`,
    sentence: `The walker stands at ${place(walker)}, where f = ${fixed(so.value, 3)}. Best so far: ${fixed(so.best.value, 3)} at ${place(best)}.`,
  };
}
