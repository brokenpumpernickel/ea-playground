import { landscapeFunctionInfo, type PsoBoundary, type PsoSetup, type PsoTopology } from '../../engine';
import { psoMenuEntry } from '../menu';
import { generationWords, type Brand, type ShellWords } from '../shell';

export const count = (v: number): string => v.toLocaleString('en-US');
/** Three significant figures without trailing zeros, with a true minus: 200, 1.96, −0.4, 0.0123. */
export const sig = (v: number): string => String(Number(v.toPrecision(3)) + 0).replace('-', '−');

export const topologyNames: Record<PsoTopology, string> = { swarm: 'swarm', ring: 'ring' };
export const boundaryNames: Record<PsoBoundary, string> = { absorb: 'walls absorb', reflect: 'walls reflect', fly: 'particles may fly out' };

/** The ribbon: one entry per stage. */
export const psoStages: readonly (readonly [string, string])[] = [
  ['move', 'Move'],
  ['evaluate', 'Evaluate'],
  ['share', 'Share'],
];

export const ribbonIndexOf = (stage: string): number => (stage === 'evaluate' ? 1 : stage === 'share' ? 2 : 0);

export const psoWords: ShellWords = {
  ...generationWords,
  cycle: 'iteration',
  cycles: 'iterations',
  short: 'it',
  microButton: 'Step',
  stageButton: 'Stage',
  cycleButton: 'Iteration',
  stage: 'stage',
  ribbon: 'Stages of an iteration',
  history: 'recorded iterations, stages and particles',
  limit: 'iteration limit',
};

export const startName = 'the swarm placed';

export const stageNameOf = (stage: string): string => (stage === 'move' ? 'the move' : stage === 'evaluate' ? 'the evaluation' : stage === 'share' ? 'the share' : startName);

export const psoBrand = (setup: PsoSetup, topology: PsoTopology, boundary: PsoBoundary, preset?: string): Brand => ({
  id: psoMenuEntry.id,
  name: psoMenuEntry.name,
  logo: 'vᵢ',
  ...(preset
    ? { subtitle: `Preset: ${preset}`, namesPreset: true }
    : { subtitle: `${landscapeFunctionInfo[setup.function].name} · ${count(setup.particles)} particles · ${topologyNames[topology]} · ${boundaryNames[boundary]}` }),
});
