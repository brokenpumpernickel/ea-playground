import type { AnnealRule, AnnealSetup } from '../../engine';
import { annealMenuEntry } from '../menu';
import { generationWords, type Brand, type ShellWords } from '../shell';

export const count = (v: number): string => v.toLocaleString('en-US');
/** Three significant figures without trailing zeros: 200, 1.96, 0.4, 0.0123. */
export const sig = (v: number): string => String(Number(v.toPrecision(3))).replace('-', '−');
/** A fixed number of decimals, with a true minus sign and no "−0.00". */
export const fixed = (v: number, decimals = 2): string => v.toFixed(decimals).replace(/^-(?=0\.?0*$)/, '').replace('-', '−');

/** The length of a tour: a whole number where the map's rule makes it one, else one decimal. */
export const lengthText = (length: number): string => (Number.isInteger(length) ? count(length) : fixed(length, 1));
/** A probability: three significant figures, or "less than 0.001". */
export const chanceText = (p: number): string => (p > 0 && p < 0.001 ? 'less than 0.001' : sig(p));

export const temperatureText = (temperature: number | null): string => (temperature === null ? 'no temperature' : `T = ${sig(temperature)}`);

export const ruleNames: Record<AnnealRule, string> = { metropolis: 'Metropolis', fixed: 'Fixed chance (paper)', greedy: 'Only better' };

const phaseNames = { propose: 'Propose', judge: 'Judge', statistics: 'Statistics', apply: 'Apply' } as const;
export type Phase = keyof typeof phaseNames;

/** The phases of a move, which are what the ribbon lists: only the Datasaurus checks statistics. */
export const phasesOf = (problem: AnnealSetup['problem']): readonly (readonly [Phase, string])[] =>
  (['propose', 'judge', ...(problem === 'datasaurus' ? (['statistics'] as const) : []), 'apply'] as const).map((phase) => [phase, phaseNames[phase]] as const);

export const annealWords = (movesPerBlock: number): ShellWords => ({
  ...generationWords,
  cycle: 'block',
  cycles: 'blocks',
  short: 'block',
  microButton: 'Step',
  stageButton: 'Move',
  cycleButton: `${count(movesPerBlock)} ${movesPerBlock === 1 ? 'move' : 'moves'}`,
  stage: 'move',
  ribbon: 'Steps of a move',
  history: 'recorded blocks, moves and their steps',
  limit: 'end of the schedule',
});

const examples: Record<AnnealSetup['problem'], { readonly chip: string; readonly subtitle: string; readonly start: string }> = {
  datasaurus: { chip: 'Datasaurus', subtitle: 'Move the points into a shape, keep the statistics', start: 'the starting points' },
  landscape: { chip: 'Landscape', subtitle: 'One walker looks for the best place', start: 'the starting place' },
  tsp: { chip: 'TSP', subtitle: 'Find a short tour by small changes', start: 'the starting tour' },
};

export const startNameOf = (problem: AnnealSetup['problem']): string => examples[problem].start;

export const annealBrand = (setup: AnnealSetup, preset?: string): Brand => ({
  id: annealMenuEntry.id,
  name: annealMenuEntry.name,
  logo: 'T↓',
  // a preset's name is too long for a chip beside this algorithm's, so it takes the line under it
  ...(preset ? { subtitle: `Preset: ${preset}`, namesPreset: true } : { subtitle: examples[setup.problem].subtitle }),
  chip: examples[setup.problem].chip,
});
