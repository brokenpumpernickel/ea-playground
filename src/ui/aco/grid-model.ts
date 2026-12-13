import { choiceAt, colonyOf, type AcoGridSetup, type AcoParams, type AcoState, type IterationSoFar } from '../../engine';

/** What the grid's pictures need from the screen. */
export interface GridShown {
  readonly setup: AcoGridSetup;
  readonly params: AcoParams;
  readonly before: AcoState;
  readonly so: IterationSoFar;
  /** True while the ants build. */
  readonly building: boolean;
}

export interface GridBar {
  readonly index: number;
  readonly tau: number;
  /** τ as a share of the iteration's scale. */
  readonly share: number;
  /** The value the depositing point lays on. */
  readonly deposit: boolean;
  /** The value the choosing ant has taken. */
  readonly pick: boolean;
  /** Held at τmin or τmax by the clamp on show. */
  readonly bound: boolean;
}

export interface GridView {
  readonly n: number;
  /** q of every grid point, by [x index][y index]. */
  readonly q: readonly (readonly number[])[];
  /** Pheromone on the values of x (row 0) and of y (row 1). */
  readonly rows: readonly [readonly GridBar[], readonly GridBar[]];
  /** The points of the ants that have finished. */
  readonly ants: readonly (readonly [number, number])[];
  /** The ant choosing: x alone once x is taken, or its point. */
  readonly current: { readonly x: number; readonly y: number | null } | null;
  readonly best: readonly [number, number] | null;
  readonly depositing: readonly [number, number] | null;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b));

export function gridView(shown: GridShown, scale: number): GridView {
  const colony = colonyOf(shown.setup);
  const n = colony.n;
  const q = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => colony.valueOf([i, j])));
  const last = shown.so.last;
  const depositing = last?.kind === 'deposit' ? ([last.path[0]!, last.path[1]!] as const) : null;
  const path = shown.so.current?.path ?? [];
  const clamp = shown.so.clamp;
  const row = (r: 0 | 1): GridBar[] =>
    Array.from({ length: n }, (_, index) => {
      const tau = shown.so.tau[r * n + index]!;
      return { index, tau, share: tau / scale, deposit: depositing?.[r] === index, pick: path[r] === index, bound: clamp !== null && (near(tau, clamp.lo) || near(tau, clamp.hi)) };
    });
  const best = shown.so.best ?? shown.before.best;
  return {
    n,
    q,
    rows: [row(0), row(1)],
    ants: shown.so.ants.map((ant) => [ant.path[0]!, ant.path[1]!] as const),
    current: path.length > 0 ? { x: path[0]!, y: path[1] ?? null } : null,
    best: best ? [best.path[0]!, best.path[1]!] : null,
    depositing,
  };
}

/** Where the next ants would land, from the pheromone as it stands: p(x) · p(y) for every grid point, as a share of the largest. */
export function landingChances(shown: Pick<GridShown, 'setup' | 'params' | 'so'>): { readonly x: number; readonly y: number; readonly p: number; readonly share: number }[] {
  const px = choiceAt(shown.setup, shown.so.tau, shown.params, []).probabilities;
  const py = choiceAt(shown.setup, shown.so.tau, shown.params, [0]).probabilities;
  const largest = Math.max(...px) * Math.max(...py);
  const out: { x: number; y: number; p: number; share: number }[] = [];
  px.forEach((a, x) => py.forEach((b, y) => out.push({ x, y, p: a * b, share: (a * b) / largest })));
  return out;
}
