import type { Chromosome } from '../chromosome';
import type { Algorithm } from '../../run/contract';
import type { Rng } from '../../run/rng';
import { cgpLimits, cgpShape, errorTolerance, nodeAt, nodesInUse, outputAddresses, scoreProgram, validValues, type CgpSetup, type CgpShape } from './program';

/**
 * The (1 + λ) evolution strategy CGP is usually run with: one parent makes λ children by point mutation (there is no
 * crossover), and the best child takes the parent's place if it is better or, when that is accepted, equally good.
 * Accepting equals lets the genes of unused nodes wander ("neutral drift") until a mutation brings them into use.
 */

/** What may change at a generation boundary. */
export interface CgpParams {
  /** λ, the number of children. */
  readonly children: number;
  readonly mutation: {
    /** Off: the children are copies of the parent and nothing is drawn. */
    readonly enabled: boolean;
    /** The chance of each gene: it mutates when its draw u is below this. */
    readonly probability: number;
  };
  /** Whether a child that is only as good as the parent takes its place. */
  readonly acceptEqual: boolean;
  readonly stop: { readonly generationLimit: number };
}

export const cgpDefaultSetup: CgpSetup = { task: 'quartic', rows: 3, cols: 6, xor: true };
export const cgpDefaultParams: CgpParams = { children: 4, mutation: { enabled: true, probability: 0.05 }, acceptEqual: true, stop: { generationLimit: 2000 } };
export const cgpDefaultSeed = 42;

export interface CgpIndividual {
  readonly id: number;
  readonly genes: Chromosome;
  readonly error: number;
  readonly fitness: number;
  readonly solved: boolean;
}

export interface CgpState {
  readonly generation: number;
  readonly parent: CgpIndividual;
  /** The id the next new individual gets. */
  readonly nextId: number;
  /** How many programs have been scored, the first one included. */
  readonly evaluations: number;
  /** The last generation whose parent was strictly better than the one before (0 = the first). */
  readonly lastImprovement: number;
}

/** One mutated gene: the draw that chose it and the draw that picked its new value. */
export interface CgpChange {
  /** 0-based position in the genotype. */
  readonly gene: number;
  readonly from: number;
  readonly to: number;
  readonly u: number;
  readonly r: number;
}

/** `silent`: only genes of unused nodes changed, so the program is the same one. `equal`: another program, same error. */
export type CgpVerdict = 'better' | 'equal' | 'silent' | 'worse';
/** Why selection did what it did with the best child. */
export type CgpReason = 'better' | 'equal' | 'equal-refused' | 'worse';

export type CgpEvent =
  | { readonly stage: 'setup'; readonly individual: CgpIndividual; readonly draws: readonly number[] }
  | {
      readonly stage: 'mutation';
      /** 1-based. */
      readonly child: number;
      readonly id: number;
      readonly decision: 'mutated' | 'unchanged' | 'bypassed';
      readonly threshold: number;
      /** The parent's genes and the child's. */
      readonly before: Chromosome;
      readonly after: Chromosome;
      readonly changes: readonly CgpChange[];
      /** One draw u per gene, in gene order; absent when mutation is off. */
      readonly draws?: readonly number[];
    }
  | { readonly stage: 'evaluation'; readonly child: number; readonly individual: CgpIndividual; readonly verdict: CgpVerdict }
  | {
      readonly stage: 'selection';
      /** The children with the lowest error (several when they tie). */
      readonly best: readonly number[];
      /** The draw that broke a tie; absent when there was none. */
      readonly draw?: number;
      readonly chosen: number;
      readonly accepted: boolean;
      readonly reason: CgpReason;
      readonly previousId: number;
      /** The parent after this generation. */
      readonly parentId: number;
    };

const sameError = (a: number, b: number) => Math.abs(a - b) < errorTolerance;

/** Whether two genotypes are the same program: the same outputs, from nodes in use that have the same genes. */
export function sameProgram(shape: CgpShape, a: Chromosome, b: Chromosome): boolean {
  const outputsA = outputAddresses(shape, a);
  const outputsB = outputAddresses(shape, b);
  if (outputsA.some((address, k) => address !== outputsB[k])) return false;
  return nodesInUse(shape, a).every((used, node) => {
    if (!used) return true;
    const x = nodeAt(shape, a, node);
    const y = nodeAt(shape, b, node);
    return x.fn === y.fn && x.a === y.a && x.b === y.b;
  });
}

const scored = (shape: CgpShape, id: number, genes: Chromosome): CgpIndividual => {
  const { error, fitness, solved } = scoreProgram(shape, genes);
  return { id, genes, error, fitness, solved };
};

/** A whole number from 0 to k − 1. */
const pick = (u: number, k: number) => Math.min(k - 1, Math.floor(u * k));

function mutated(shape: CgpShape, parent: Chromosome, params: CgpParams, rng: Rng) {
  const genes = [...parent];
  const changes: CgpChange[] = [];
  if (!params.mutation.enabled) return { genes, changes, draws: undefined };
  const draws: number[] = [];
  for (let gene = 0; gene < genes.length; gene++) {
    const u = rng.next();
    draws.push(u);
    if (!(u < params.mutation.probability)) continue;
    // a different value: draw among the others and step over the present one
    const r = rng.next();
    const from = genes[gene]!;
    let to = pick(r, validValues(shape, gene) - 1);
    if (to >= from) to++;
    genes[gene] = to;
    changes.push({ gene, from, to, u, r });
  }
  return { genes, changes, draws };
}

export function validateCgpParams(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['The parameters must be an object.'];
  const params = value as Record<string, unknown>;
  const unknown = (object: Record<string, unknown>, keys: string[], what: string) =>
    Object.keys(object)
      .filter((key) => !keys.includes(key))
      .map((key) => `${what} an unknown key "${key}".`);
  const problems = unknown(params, ['children', 'mutation', 'acceptEqual', 'stop'], 'The parameters have');
  const whole = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
  if (!whole(params.children, cgpLimits.minChildren, cgpLimits.maxChildren)) problems.push(`Children must be a whole number from ${cgpLimits.minChildren} to ${cgpLimits.maxChildren}.`);
  const mutation = params.mutation as Record<string, unknown> | undefined;
  if (typeof mutation !== 'object' || mutation === null) problems.push('Mutation must be an object with "enabled" and "probability".');
  else {
    problems.push(...unknown(mutation, ['enabled', 'probability'], 'Mutation has'));
    if (typeof mutation.enabled !== 'boolean') problems.push('Mutation on/off must be true or false.');
    if (!(typeof mutation.probability === 'number' && mutation.probability >= 0 && mutation.probability <= 1)) problems.push('The mutation probability must be a number from 0 to 1.');
  }
  if (typeof params.acceptEqual !== 'boolean') problems.push('"Accept equally good children" must be true or false.');
  const stop = params.stop as Record<string, unknown> | undefined;
  if (typeof stop !== 'object' || stop === null) problems.push('The stop criteria must be an object with "generationLimit".');
  else {
    problems.push(...unknown(stop, ['generationLimit'], 'The stop criteria have'));
    if (!whole(stop.generationLimit, 1, Number.MAX_SAFE_INTEGER)) problems.push('The generation limit must be a whole number of at least 1.');
  }
  return problems;
}

/** Cartesian genetic programming, as the shared run layer sees it (ADR 0003). */
export const cgpAlgorithm: Algorithm<CgpSetup, CgpParams, CgpState, CgpEvent> = {
  start(setup, rng) {
    const shape = cgpShape(setup);
    const draws: number[] = [];
    const genes = Array.from({ length: shape.length }, (_, gene) => {
      const u = rng.next();
      draws.push(u);
      return pick(u, validValues(shape, gene));
    });
    const parent = scored(shape, 1, genes);
    return { state: { generation: 0, parent, nextId: 2, evaluations: 1, lastImprovement: 0 }, events: [{ stage: 'setup', individual: parent, draws }] };
  },

  step(state, setup, params, rng) {
    const shape = cgpShape(setup);
    const generation = state.generation + 1;
    const events: CgpEvent[] = [];
    const children: Chromosome[] = [];
    for (let child = 1; child <= params.children; child++) {
      const { genes, changes, draws } = mutated(shape, state.parent.genes, params, rng);
      children.push(genes);
      events.push({
        stage: 'mutation',
        child,
        id: state.nextId + child - 1,
        decision: !params.mutation.enabled ? 'bypassed' : changes.length > 0 ? 'mutated' : 'unchanged',
        threshold: params.mutation.probability,
        before: state.parent.genes,
        after: genes,
        changes,
        ...(draws ? { draws } : {}),
      });
    }

    const individuals = children.map((genes, k) => scored(shape, state.nextId + k, genes));
    individuals.forEach((individual, k) => {
      const verdict: CgpVerdict = sameProgram(shape, state.parent.genes, individual.genes)
        ? 'silent'
        : sameError(individual.error, state.parent.error)
          ? 'equal'
          : individual.error < state.parent.error
            ? 'better'
            : 'worse';
      events.push({ stage: 'evaluation', child: k + 1, individual, verdict });
    });

    const lowest = Math.min(...individuals.map((i) => i.error));
    const best = individuals.flatMap((individual, k) => (sameError(individual.error, lowest) ? [k + 1] : []));
    const draw = best.length > 1 ? rng.next() : undefined;
    const chosen = best[draw === undefined ? 0 : pick(draw, best.length)]!;
    const candidate = individuals[chosen - 1]!;
    const reason: CgpReason = sameError(candidate.error, state.parent.error)
      ? params.acceptEqual
        ? 'equal'
        : 'equal-refused'
      : candidate.error < state.parent.error
        ? 'better'
        : 'worse';
    const accepted = reason === 'better' || reason === 'equal';
    const parent = accepted ? candidate : state.parent;
    events.push({ stage: 'selection', best, ...(draw === undefined ? {} : { draw }), chosen, accepted, reason, previousId: state.parent.id, parentId: parent.id });

    const next: CgpState = {
      generation,
      parent,
      nextId: state.nextId + params.children,
      evaluations: state.evaluations + params.children,
      lastImprovement: reason === 'better' ? generation : state.lastImprovement,
    };
    const stops = [...(parent.solved ? ['solved'] : []), ...(generation >= params.stop.generationLimit ? ['generation-limit'] : [])];
    return { state: next, events, stops };
  },

  microStepOf(event) {
    switch (event.stage) {
      case 'setup':
        return null;
      case 'mutation':
      case 'evaluation':
        return event.child;
      case 'selection':
        return 1;
    }
  },

  setupDifferences(a, b) {
    return [
      ...(a.task !== b.task ? ['task'] : []),
      ...(a.rows !== b.rows ? ['rows'] : []),
      ...(a.cols !== b.cols ? ['columns'] : []),
      ...(a.xor !== b.xor ? ['XOR'] : []),
    ];
  },

  warnings(_setup, params) {
    return params.stop.generationLimit > cgpLimits.generationLimit
      ? [`A generation limit of ${params.stop.generationLimit} is above the supported maximum of ${cgpLimits.generationLimit}, so scrubbing and plots may become slow.`]
      : [];
  },
};
