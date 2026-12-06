import { curvePoints, runProgram, type CgpShape } from '../../engine';
import type { Shown } from './shown';

/** What a program does, against what is wanted of it. Nothing of a child's behaviour is given before it is evaluated. */

type Program = Pick<Shown, 'genes' | 'base' | 'evaluated'>;

export interface CurvePoint {
  readonly x: number;
  readonly target: number;
  readonly program: number | null;
  /** The parent before, when it is another program to compare with. */
  readonly before: number | null;
  /** The values kept inside the frame, as they are drawn. */
  readonly drawn: { readonly program: number | null; readonly before: number | null };
}
export interface CurveModel {
  readonly yMin: number;
  readonly yMax: number;
  readonly points: readonly CurvePoint[];
  /** Whether some value lies outside the frame. */
  readonly clipped: boolean;
}

export function curveModel(shape: CgpShape, shown: Program): CurveModel {
  const targets = shape.task.targets.map((row) => row[0]!);
  // the frame depends on the task only, so that it does not jump from program to program
  // down to below −1, so that the first guesses (y = x, y = x − 1 …) are mostly inside
  const yMin = Math.min(-1, ...targets) - 0.25;
  const yMax = Math.max(1, ...targets) + 0.35;
  const program = shown.evaluated ? runProgram(shape, shown.genes).map((row) => row[0]!) : null;
  const before = shown.base ? runProgram(shape, shown.base).map((row) => row[0]!) : null;
  let clipped = false;
  const keep = (value: number | null) => {
    if (value === null) return null;
    if (!(value >= yMin && value <= yMax)) clipped = true;
    return value > yMax ? yMax : value >= yMin ? value : yMin;
  };
  const points = curvePoints.map((x, i): CurvePoint => {
    const at = { program: program ? program[i]! : null, before: before ? before[i]! : null };
    return { x, target: targets[i]!, ...at, drawn: { program: keep(at.program), before: keep(at.before) } };
  });
  return { yMin, yMax, points, clipped };
}

export interface TruthCell {
  readonly want: number;
  readonly got: number | null;
  readonly ok: boolean | null;
}
export interface TruthModel {
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
  readonly rows: readonly { readonly inputs: readonly number[]; readonly cells: readonly TruthCell[] }[];
}

export function truthModel(shape: CgpShape, shown: Program): TruthModel {
  const { task } = shape;
  const got = shown.evaluated ? runProgram(shape, shown.genes) : null;
  return {
    inputs: task.inputs,
    outputs: task.outputs,
    rows: task.cases.map((inputs, i) => ({
      inputs,
      cells: task.targets[i]!.map((want, k): TruthCell => (got ? { want, got: got[i]![k]!, ok: got[i]![k] === want } : { want, got: null, ok: null })),
    })),
  };
}
