import { expect } from 'vitest';
import { annealAlgorithm, type AnnealEvent, type ApplyEvent } from '../../engine';
import { createRun } from '../../run';
import { presets, type AnnealPreset } from './presets';

/** Every number a preset's text gives is measured with the real engine by the preset tests. */
export const preset = (id: string): AnnealPreset => presets.find((p) => p.id === id)!;

/** Plays the preset's whole schedule, with its own seed unless another is given. */
export const play = (p: Pick<AnnealPreset, 'setup' | 'params' | 'seed'>, seed = p.seed) => {
  const run = createRun(annealAlgorithm, { setup: p.setup, params: p.params, seed }, { eventCacheSize: 1 });
  for (let k = 0; k < p.params.stop.generationLimit; k++) run.forwardCycle();
  return { run, end: run.snapshot(p.params.stop.generationLimit).state };
};

/** What each seed from 1 to `seeds` ends with. */
export const ends = (p: AnnealPreset, seeds: number) => Array.from({ length: seeds }, (_, k) => play(p, k + 1).end);

/** Every move of a block, as its number in the run and how it ended. */
export const movesOf = (run: ReturnType<typeof play>['run'], block: number, movesPerBlock: number) =>
  (run.events(block) as AnnealEvent[])
    .filter((e): e is ApplyEvent => 'phase' in e && e.phase === 'apply')
    .map((e) => ({ number: (block - 1) * movesPerBlock + Number(e.stage.slice(1)), ...e }));

export const mentions = (text: string, parts: readonly string[]) => {
  for (const part of parts) expect(text, part).toContain(part);
};
export const grouped = (n: number) => n.toLocaleString('en-US');
