import { expect } from 'vitest';
import { acoAlgorithm, colonyOf, type AcoParams, type AcoSetup } from '../../engine';
import { createRun } from '../../run';
import { presets, type AcoPreset } from './presets';

/** Every number a preset's text gives is measured with the real engine by the preset tests. */
export const preset = (id: string): AcoPreset => presets.find((p) => p.id === id)!;

type Config = { readonly setup: AcoSetup; readonly params: AcoParams; readonly seed: number };

/** Plays the whole run, with the preset's own seed unless another is given. */
export const play = (p: Config, seed = p.seed) => {
  const run = createRun(acoAlgorithm, { setup: p.setup, params: p.params, seed }, { eventCacheSize: 1 });
  const last = p.params.stop.generationLimit;
  for (let k = 0; k < last; k++) run.forwardCycle();
  const end = run.snapshot(last).state;
  // the iteration that found the best so far the run ends with
  let found = last;
  while (found > 1 && run.snapshot(found - 1).state.best!.value === end.best!.value) found--;
  return { run, end, found, reached: colonyOf(p.setup).reached(end.best!.value) };
};

/** How each seed from 1 to `seeds` ends. */
export const ends = (p: Config, seeds: number) => Array.from({ length: seeds }, (_, k) => play(p, k + 1));

export const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1]! + sorted[sorted.length >> 1]!) / 2;
};

export const mentions = (text: string, parts: readonly string[]) => {
  for (const part of parts) expect(text, part).toContain(part);
};
export const grouped = (n: number) => Math.round(n).toLocaleString('en-US');
