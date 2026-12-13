import type { AcoRule, AcoSetup } from '../../engine';
import { acoMenuEntry } from '../menu';
import { generationWords, type Brand, type ShellWords } from '../shell';

export const count = (v: number): string => v.toLocaleString('en-US');
/** Three significant figures without trailing zeros: 200, 1.96, 0.4, 0.0123. */
export const sig = (v: number): string => String(Number(v.toPrecision(3))).replace('-', '−');
const superscript = (text: string) => text.replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]!);
/** A pheromone value or any number of any size: 1,234 · 12.35 · 0.00364 · 4.78 × 10⁻⁸. */
export const tiny = (v: number): string => {
  const a = Math.abs(v);
  if (v === 0) return '0';
  if (a >= 100) return count(Math.round(v)).replace('-', '−');
  if (a >= 1) return v.toFixed(2).replace('-', '−');
  if (a >= 0.0001) return v.toPrecision(3).replace('-', '−');
  const [mantissa, exponent] = v.toExponential(2).split('e');
  return `${mantissa!.replace('-', '−')} × 10${superscript(String(Number(exponent)))}`;
};
/** The length of a tour: a whole number where the map's rule makes it one, else one decimal. */
export const lengthText = (length: number): string => (Number.isInteger(length) ? count(length) : length.toFixed(1));

export const ruleNames: Record<AcoRule, string> = {
  all: 'All ants',
  elitist: 'Elitist',
  ranked: 'n best, ranked',
  'iteration-best': 'Iteration best',
  'best-so-far': 'Best so far',
};

/** What the ribbon lists: the ants (each a stage of its own) are one entry. */
export const acoStages: readonly (readonly [string, string])[] = [
  ['build', 'Ants build'],
  ['evaporate', 'Evaporate'],
  ['deposit', 'Deposit'],
];

export const ribbonIndexOf = (stage: string): number => (stage === 'evaporate' ? 1 : stage === 'deposit' ? 2 : 0);

export const acoWords: ShellWords = {
  ...generationWords,
  cycle: 'iteration',
  cycles: 'iterations',
  short: 'it',
  microButton: 'Step',
  stageButton: 'Ant',
  cycleButton: 'Iteration',
  stage: 'ant',
  ribbon: 'Stages of an iteration',
  history: 'recorded iterations, ants and their choices',
  limit: 'iteration limit',
};

export const startName = 'the starting pheromone';

export const stageNameOf = (stage: string): string => (stage === 'evaporate' ? 'evaporation' : stage === 'deposit' ? 'the deposit' : stage === 'setup' ? startName : `ant ${stage.slice(1)}`);

const examples: Record<AcoSetup['problem'], { readonly chip: string; readonly subtitle: string }> = {
  tsp: { chip: 'TSP', subtitle: 'Ants build tours; pheromone guides the next ones' },
  grid: { chip: 'Grid', subtitle: 'Ants pick x, then y, from a grid of values' },
};

export const acoBrand = (setup: AcoSetup, preset?: string): Brand => ({
  id: acoMenuEntry.id,
  name: acoMenuEntry.name,
  logo: 'τᵢⱼ',
  ...(preset ? { subtitle: `Preset: ${preset}`, namesPreset: true } : { subtitle: examples[setup.problem].subtitle }),
  chip: examples[setup.problem].chip,
});
