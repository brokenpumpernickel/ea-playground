import { choiceAt, colonyOf, type AcoParams, type AcoSetup, type AcoState, type ChoiceEvent, type DepositEvent, type IterationSoFar } from '../../engine';
import { count, lengthText, ruleNames, tiny } from './words';

/** What the step panel needs from the screen. */
export interface StepShown {
  readonly setup: AcoSetup;
  /** The parameters of the iteration on show. */
  readonly params: AcoParams;
  readonly cycle: number;
  readonly before: AcoState;
  readonly after: AcoState;
  readonly so: IterationSoFar;
  readonly stage: string;
  readonly micro: number;
  /** Every deposit of the iteration on show, made at the cursor or not yet. */
  readonly deposits: readonly DepositEvent[];
}

export interface ChoiceRow {
  /** The city (from 1) or the value, as written. */
  readonly label: string;
  /** The road's length; null on a grid. */
  readonly distance: string | null;
  readonly tau: string;
  readonly eta: string | null;
  readonly weight: string;
  readonly p: string;
  readonly chosen: boolean;
}

export interface StripPart {
  readonly label: string;
  /** Where the part starts and how wide it is, as shares of the whole. */
  readonly from: number;
  readonly share: number;
  readonly chosen: boolean;
}

export interface DepositRow {
  readonly who: string;
  readonly value: string;
  readonly weight: string;
  readonly amount: string;
  readonly state: 'done' | 'now' | 'later';
}

export type StepView =
  | { readonly kind: 'start'; readonly title: string; readonly note: string; readonly formula: string; readonly lines: readonly string[] }
  | { readonly kind: 'ant'; readonly title: string; readonly note: string; readonly formula: string; readonly lines: readonly string[] }
  | {
      readonly kind: 'choice';
      readonly title: string;
      readonly note: string;
      readonly formula: string;
      /** The candidates by their chance, the most likely first (the chosen one always among them). */
      readonly rows: readonly ChoiceRow[];
      readonly more: string | null;
      /** The candidates in their own order, as the draw counts them. */
      readonly strip: readonly StripPart[];
      readonly u: number | null;
      readonly outcome: string;
      readonly after: string | null;
    }
  | { readonly kind: 'evaporate'; readonly title: string; readonly note: string; readonly formula: string; readonly boxes: readonly (readonly [string, string])[]; readonly lines: readonly string[] }
  | { readonly kind: 'deposit'; readonly title: string; readonly note: string; readonly rule: string; readonly head: readonly string[]; readonly rows: readonly DepositRow[]; readonly outcome: string | null }
  | { readonly kind: 'clamp'; readonly title: string; readonly note: string; readonly formula: readonly string[]; readonly boxes: readonly (readonly [string, string])[]; readonly lines: readonly string[] };

const minus = (text: string) => text.replace(/-/g, '−');
/** A probability with three decimals, or "< 0.001". */
export const chance = (p: number): string => (p > 0 && p < 0.001 ? '< 0.001' : p.toFixed(3));
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const gridValue = (v: number) => minus(v.toFixed(2));
const qText = (q: number) => q.toFixed(3);

export function choiceFormula(setup: AcoSetup, params: AcoParams): string {
  if (setup.problem === 'tsp') return `p(j) = τᵢⱼᵅ · ηᵢⱼᵝ / Σ over the cities not yet visited · α = ${params.alpha}, β = ${params.beta}, η = 1 / distance`;
  return `p(value) = τᵅ / Σ over the ${setup.values} values · α = ${params.alpha} · no η: a grid point has no distance to go by`;
}

export function ruleText(setup: AcoSetup, params: AcoParams): string {
  const what = setup.problem === 'tsp' ? 'Q / L' : 'Q × q';
  const n = params.ranked;
  const rule = {
    all: `Every ant adds ${what} (All ants: Ant System).`,
    elitist: `Every ant adds ${what}, and the best so far adds e = ${params.elite} times that (Elitist).`,
    ranked:
      n === 1
        ? `The best ant of the iteration adds ${what}, and the best so far 2 times that (n best, ranked).`
        : `The ${n} best ants of the iteration add ${n === 2 ? '2 and 1' : `${n}, ${n - 1}, …, 1`} times ${what}, and the best so far ${n + 1} times (n best, ranked).`,
    'iteration-best': `Only the best ant of this iteration adds ${what} (Iteration best).`,
    'best-so-far': `Only the best so far adds ${what} (Best so far).`,
  }[params.rule];
  return params.bounds ? `${rule} Then every value is held between τmin and τmax.` : rule;
}

function choiceView(shown: StepShown, event: ChoiceEvent): StepView {
  const { setup, params, before } = shown;
  const colony = colonyOf(setup);
  const tsp = colony.kind === 'tsp';
  const path = event.path.slice(0, -1);
  const choice = choiceAt(setup, before.tau, params, path);
  const chosenAt = choice.candidates.indexOf(event.chosen);
  const label = (c: number) => (colony.kind === 'tsp' ? String(c + 1) : gridValue(colony.values[c]!));
  const variable = event.row === 1 ? 'y' : 'x';
  const title = tsp ? `Ant ${event.ant}: from city ${event.from! + 1}, where next?` : `Ant ${event.ant}: which value of ${variable}?`;
  const note = tsp ? `choice ${event.micro} of ${colony.steps} · ${count(choice.candidates.length)} ${choice.candidates.length === 1 ? 'city' : 'cities'} left` : `choice ${event.micro} of 2`;
  const finished = event.done ? event.done.value : null;
  const after =
    finished === null
      ? null
      : colony.kind === 'tsp'
        ? `Tour complete: length ${lengthText(finished)}${colony.reached(finished) ? ', the shortest there is' : ''}.`
        : `The ant lands on (${label(event.path[0]!)}, ${label(event.path[1]!)}): fitness ${minus(String(Number(colony.fitnessOf(event.path).toPrecision(4))))}, q = ${qText(finished)}.`;

  const strip: StripPart[] = [];
  let from = 0;
  choice.candidates.forEach((c, k) => {
    strip.push({ label: label(c), from, share: choice.probabilities[k]!, chosen: k === chosenAt });
    from += choice.probabilities[k]!;
  });

  if (event.u === null) {
    return {
      kind: 'choice', title, note, formula: choiceFormula(setup, params), rows: [], more: null, strip, u: null,
      outcome: `Only city ${label(event.chosen)} is left: the ant goes there without a draw, and then home to city ${label(event.path[0]!)}.`,
      after,
    };
  }

  const byChance = choice.candidates.map((_, k) => k).sort((a, b) => choice.probabilities[b]! - choice.probabilities[a]! || a - b);
  const top = byChance.slice(0, 7);
  if (!top.includes(chosenAt)) top.push(chosenAt);
  const rows: ChoiceRow[] = top.map((k) => {
    const c = choice.candidates[k]!;
    return {
      label: label(c),
      distance: colony.kind === 'tsp' ? lengthText(colony.distance[event.from! * colony.n + c]!) : null,
      tau: tiny(choice.tau[k]!),
      eta: choice.eta ? tiny(choice.eta[k]!) : null,
      weight: tiny(choice.weights[k]!),
      p: chance(choice.probabilities[k]!),
      chosen: k === chosenAt,
    };
  });
  const rest = byChance.filter((k) => !top.includes(k));
  const restP = chance(rest.reduce((s, k) => s + choice.probabilities[k]!, 0));
  const more = rest.length > 0 ? `and ${count(rest.length)} more, together p ${restP.startsWith('<') ? restP : `= ${restP}`}` : null;
  const part = strip[chosenAt]!;
  const rank = byChance.indexOf(chosenAt) + 1;
  const name = tsp ? `city ${part.label}` : `${variable} = ${part.label}`;
  const even = choice.even ? ' Every candidate weighed 0 (the pheromone ran out), so they were equally likely.' : '';
  // as many decimals as it takes for the share's two ends, and the draw, to read differently
  let digits = 3;
  while (digits < 9 && (part.from.toFixed(digits) === (part.from + part.share).toFixed(digits) || event.u.toFixed(digits) === (part.from + part.share).toFixed(digits))) digits++;
  const outcome = `u = ${event.u.toFixed(digits)} falls in ${name}'s share (${part.from.toFixed(digits)} to ${(part.from + part.share).toFixed(digits)}, counting in ${tsp ? 'city' : 'value'} order): ${rank === 1 ? 'the most likely choice' : `the ${ordinal(rank)} most likely`}.${even}`;
  return { kind: 'choice', title, note, formula: choiceFormula(setup, params), rows, more, strip, u: event.u, outcome, after };
}

export function stepView(shown: StepShown): StepView {
  const { setup, params, so, stage, micro, before } = shown;
  const colony = colonyOf(setup);
  const tsp = colony.kind === 'tsp';
  const things = tsp ? 'tours' : 'points';

  if (shown.cycle === 0) {
    return {
      kind: 'start',
      title: 'Before the first iteration',
      note: `τ₀ = ${tiny(setup.tau0)}`,
      formula: choiceFormula(setup, params),
      lines: [
        `Every ${tsp ? 'road' : 'value'} starts with the same pheromone, τ₀ = ${tiny(setup.tau0)}.`,
        `Each iteration, ${count(setup.ants)} ants each build a ${tsp ? 'tour' : 'point'} from the pheromone, ${tsp ? `ant k starting at city k${setup.ants > colony.n ? ' (wrapping round)' : ''}` : 'choosing a value of x, then one of y'}. The pheromone does not change while they build.`,
        `Then it evaporates (every τ × (1 − ρ) = × ${minus(String(Number((1 - params.rho).toFixed(4))))}) and the chosen ${things} deposit. ${ruleText(setup, params)}`,
      ],
    };
  }

  if (stage.startsWith('a')) {
    const last = so.last;
    if (micro > 0 && last?.kind === 'choice') return choiceView(shown, last);
    const ant = Number(stage.slice(1));
    const start = so.current?.path[0];
    return {
      kind: 'ant',
      title: `Ant ${ant} of ${count(setup.ants)}`,
      note: tsp ? `starts at city ${start! + 1}` : 'about to choose',
      formula: choiceFormula(setup, params),
      lines: tsp
        ? [`Ant ${ant} starts at city ${start! + 1}${setup.ants > colony.n ? ' (ants wrap round the cities)' : ''}: no draw. It will choose ${colony.steps} times, each time among the cities it has not visited.`]
        : [`Ant ${ant} will choose a value of x, then a value of y, each by its pheromone alone.`],
    };
  }

  if (stage === 'evaporate') {
    const total = (tau: readonly number[]) => tau.reduce((s, v) => s + v, 0) / (tsp ? 2 : 1);
    return {
      kind: 'evaporate',
      title: 'Evaporation',
      note: `ρ = ${params.rho}`,
      formula: `τ ← (1 − ρ) · τ = ${minus(String(Number((1 - params.rho).toFixed(4))))} · τ, on every ${tsp ? 'road' : 'value'}`,
      boxes: [
        ['largest τ', `${tiny(Math.max(...before.tau))} → ${tiny(Math.max(...so.tau))}`],
        ['all the pheromone', `${tiny(total(before.tau))} → ${tiny(total(so.tau))}`],
      ],
      lines: [
        `Every value shrinks by the same share, so the ${tsp ? 'roads' : 'values'} keep their order. What evaporation changes is the weight of the past: the deposits that follow count for more against what is left.`,
        'The ants of this iteration already chose with the pheromone as it was; this is for the next iteration.',
      ],
    };
  }

  // the deposit stage: the deposits one by one, then the clamp
  const all = shown.deposits;
  if (so.clamp) {
    const { lo, hi, raised, lowered } = so.clamp;
    const best = so.best!.value;
    return {
      kind: 'clamp',
      title: 'MAX–MIN: held between the bounds',
      note: '',
      formula: [
        tsp ? `τmax = Q / (ρ · L_best) = ${params.q} / (${params.rho} × ${lengthText(best)}) = ${tiny(hi)}` : `τmax = Q · q_best / ρ = ${params.q} × ${qText(best)} / ${params.rho} = ${tiny(hi)}`,
        `τmin = τmax / (2 × ${colony.n}) = ${tiny(lo)}`,
      ],
      boxes: [
        ['raised to τmin', count(raised)],
        ['lowered to τmax', count(lowered)],
      ],
      lines: [`No ${tsp ? 'road' : 'value'} can fade below τmin, so every one keeps a chance of being chosen, and none can grow past τmax.`],
    };
  }
  const rows: DepositRow[] = all.map((d, k) => ({
    who: d.who === 'best' ? `best so far (iteration ${d.iteration}, ant ${d.ant})` : `ant ${d.ant}${d.rank !== null && params.rule === 'ranked' ? ` (${ordinal(d.rank)})` : ''}`,
    value: tsp ? lengthText(d.value) : qText(d.value),
    weight: String(d.weight),
    amount: tiny(d.amount),
    state: k + 1 < micro ? 'done' : k + 1 === micro ? 'now' : 'later',
  }));
  const now = micro > 0 ? all[micro - 1] : undefined;
  const outcome = !now
    ? null
    : colony.kind === 'tsp'
      ? `${now.weight} × Q / L = ${now.weight} × ${params.q} / ${lengthText(now.value)} = ${tiny(now.amount)}, added to each of its ${colony.n} roads (both ways).`
      : `${now.weight} × Q × q = ${now.weight} × ${params.q} × ${qText(now.value)} = ${tiny(now.amount)}, added to x = ${gridValue(colony.values[now.path[0]!]!)} and to y = ${gridValue(colony.values[now.path[1]!]!)}.`;
  return {
    kind: 'deposit',
    title: now ? `Deposit: ${now.who === 'best' ? 'the best so far' : `ant ${now.ant}`}` : 'The deposit',
    note: `${ruleNames[params.rule]} · ${now ? `${micro} of ${count(all.length)}` : `${count(all.length)} to make`}`,
    rule: ruleText(setup, params),
    head: ['who', tsp ? 'length' : 'q', 'weight', `adds to each ${tsp ? 'road' : 'value'}`],
    rows,
    outcome,
  };
}
