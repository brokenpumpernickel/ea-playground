import { acceptanceChance, annealRules, temperatureAt, type AnnealParams, type AnnealRule, type AnnealSetup, type BlockSoFar } from '../../engine';
import { chanceText, count, ruleNames, sig } from './words';

export interface RuleView {
  /** How much worse the right-hand end of the chart is. */
  readonly worst: number;
  /** p against how much worse (as a fraction of `worst`), one curve per rule. */
  readonly curves: readonly { readonly rule: AnnealRule; readonly name: string; readonly running: boolean; readonly points: readonly (readonly [number, number])[] }[];
  /** The move on show, once judged, if it is worse. */
  readonly mark?: { readonly x: number; readonly p: number; readonly label: string };
  readonly schedule?: { readonly title: string; readonly note: string; readonly moves: string; readonly values: readonly number[]; /** The block on show, from 1. */ readonly at: number };
  readonly tally: readonly { readonly key: 'better' | 'worse' | 'refused' | 'stats'; readonly name: string; readonly count: number }[];
}

/** How much worse the moves of an example typically are, which sets the width of the chart. */
function worstOf(setup: AnnealSetup, params: AnnealParams): number {
  if (setup.problem === 'datasaurus') return 2.5 * params.step;
  if (setup.problem === 'tsp') return 3 * params.cooling.metropolis.start;
  return { 'single-peak': 0.5, 'two-peaks': 0.5, rastrigin: 30, himmelblau: 100 }[setup.function];
}

const units: Record<AnnealSetup['problem'], string> = { datasaurus: 'in units of distance', landscape: 'in units of f', tsp: 'in units of tour length' };

export function ruleView(setup: AnnealSetup, params: AnnealParams, block: number, so: BlockSoFar): RuleView {
  const worst = worstOf(setup, params);
  const blocks = params.stop.generationLimit;
  const temperature = (rule: AnnealRule) => (rule === 'greedy' ? 0 : temperatureAt(params.cooling[rule], block, blocks));
  const curves = annealRules.map((rule) => ({
    rule,
    name: ruleNames[rule],
    running: rule === params.rule,
    // at the left edge: a move worse by next to nothing, not one that is no worse
    points: Array.from({ length: 101 }, (_, k) => [k / 100, acceptanceChance(rule, k === 0 ? worst / 1000 : (k / 100) * worst, temperature(rule))] as const),
  }));
  const judge = so.last?.judge;
  const mark = judge && judge.delta > 0 ? { x: Math.min(1, judge.delta / worst), p: judge.p, label: `this move: p ${judge.p > 0 && judge.p < 0.001 ? '' : '= '}${chanceText(judge.p)}${judge.delta > worst ? ' (further right)' : ''}` } : undefined;
  let schedule: RuleView['schedule'];
  if (params.rule !== 'greedy') {
    const cooling = params.cooling[params.rule];
    const at = Math.min(block, blocks);
    schedule = {
      title: `Temperature ${sig(temperature(params.rule))}, ${params.rule === 'fixed' ? 'a chance from 0 to 1' : units[setup.problem]}`,
      note: `${cooling.curve === 'constant' ? 'constant temperature' : `${cooling.curve} cooling`}, one level per ${count(params.movesPerBlock)} moves`,
      moves: `${count(params.movesPerBlock * blocks)} moves`,
      values: Array.from({ length: blocks }, (_, k) => temperatureAt(cooling, k + 1, blocks)),
      at,
    };
  }
  const { better, equal, worse, refused, stats } = so.tally;
  return {
    worst,
    curves,
    ...(mark ? { mark } : {}),
    ...(schedule ? { schedule } : {}),
    tally: [
      { key: 'better', name: 'better, taken', count: better },
      { key: 'worse', name: 'not better, taken', count: equal + worse },
      { key: 'refused', name: 'refused by the rule', count: refused },
      ...(setup.problem === 'datasaurus' ? [{ key: 'stats' as const, name: 'refused by statistics', count: stats }] : []),
    ],
  };
}
