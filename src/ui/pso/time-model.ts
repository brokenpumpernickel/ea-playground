import { landscapeFunctionInfo, type PsoSetup, type PsoState, type PsoVec } from '../../engine';
import { sig } from './words';

/** What the panel is drawn from: the recorded iterations and where the cursor stands. */
export interface TimeInput {
  /** The swarm at the end of an iteration (0: as placed). */
  readonly state: (iteration: number) => PsoState;
  /** The newest recorded iteration. */
  readonly last: number;
  /** The iteration under the cursor. */
  readonly cycle: number;
  /** Whether the cursor stands at the end of its iteration. */
  readonly atEnd: boolean;
  /** The iteration limit: the axis runs to it. */
  readonly limit: number;
}

type Series = readonly (readonly [iteration: number, value: number])[];

export interface Picture {
  readonly iteration: number;
  readonly caption: string;
  readonly value: string;
  readonly current: boolean;
  readonly places: readonly PsoVec[];
}

export interface TimeView {
  readonly label: string;
  /** The iteration at the right-hand end of the axes. */
  readonly total: number;
  /** f, not the fitness: where f is minimised the two differ in sign. */
  readonly best: Series;
  readonly meanNow: Series;
  readonly meanBest: Series;
  readonly optimum: { readonly value: number; readonly label: string };
  readonly low: number;
  readonly high: number;
  readonly spread: Series;
  readonly speed: Series;
  readonly distanceHigh: number;
  /** Where the cursor stands on the axis: half way through an iteration not yet finished. */
  readonly at: number;
  readonly pictures: readonly Picture[];
}

export const nearestIteration = (at: number, last: number): number => Math.min(last, Math.max(0, Math.round(at)));

export function timeView(setup: PsoSetup, { state, last, cycle, atEnd, limit }: TimeInput): TimeView {
  const info = landscapeFunctionInfo[setup.function];
  const f = (fitness: number) => (info.goal === 'minimise' ? -fitness : fitness);
  const finished = atEnd ? cycle : cycle - 1;
  const states = Array.from({ length: finished + 1 }, (_, k) => state(k));
  const series = (of: (s: PsoState) => number | null): Series => states.flatMap((s, k) => (of(s) === null ? [] : [[k, of(s)!] as const]));
  const best = series((s) => f(s.best.fitness));
  const meanNow = series((s) => (s.meanNow === null ? null : f(s.meanNow)));
  const meanBest = series((s) => f(s.meanBest));
  const top = info.optima[0]!;
  const optimumValue = info.objective(top.x, top.y);
  const optimum = { value: optimumValue, label: `optimum ${sig(optimumValue)}` };
  const values = [...best, ...meanNow, ...meanBest].map(([, v]) => v).concat(optimumValue);
  const low = Math.min(...values);
  const highest = Math.max(...values);
  const spread = series((s) => s.spread);
  const speed = series((s) => s.speed);
  const distanceHigh = Math.max(...[...spread, ...speed].map(([, v]) => v));

  // the end of the newest iteration counts as seen unless the cursor is still inside it
  const seen = cycle === last && !atEnd ? last - 1 : last;
  const marks = [1, 5, 10, 25].filter((k) => k < seen);
  const pictures = [...marks, seen].map((iteration): Picture => {
    const s = state(iteration);
    return { iteration, caption: iteration === 0 ? 'the start' : `iteration ${iteration}`, value: `spread ${sig(s.spread)}`, current: iteration === cycle && atEnd, places: s.x };
  });

  return {
    label: `f · ${info.goal === 'minimise' ? 'lower' : 'higher'} is better`,
    total: Math.max(limit, last),
    best,
    meanNow,
    meanBest,
    optimum,
    low,
    high: highest > low + 1e-9 ? highest : low + 1,
    spread,
    speed,
    distanceHigh: distanceHigh > 1e-9 ? distanceHigh : 1,
    at: atEnd ? cycle : cycle - 0.5,
    pictures,
  };
}
