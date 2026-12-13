import { expect, test } from '@playwright/test';
import { psoAlgorithm, type PsoState } from '../src/engine';
import { createRun } from '../src/run';
import { readdirSync, readFileSync } from 'node:fs';
import { presetFromData } from '../src/ui/pso/presets-file';
import { openPso, restart } from './pso-support';

const folder = 'src/ui/pso/presets';
const presets = readdirSync(folder)
  .sort()
  .map((file) => presetFromData(file.replace(/\.json$/, ''), JSON.parse(readFileSync(`${folder}/${file}`, 'utf8'))));

test('a preset loads after the usual question, names itself, and runs as the engine does', async ({ page }) => {
  await openPso(page);
  await page.getByRole('button', { name: /Parameters/ }).click();
  const drawer = page.getByTestId('drawer');
  await expect(drawer.getByLabel('Preset', { exact: true }).locator('option')).toHaveText(presets.map((p) => p.name));
  await drawer.getByLabel('Preset', { exact: true }).selectOption('02-peaks-ring');
  const ring = presets.find((p) => p.id === '02-peaks-ring')!;
  await expect(page.getByTestId('preset-lesson')).toHaveText(ring.lesson);
  await expect(page.getByTestId('preset-lookfor')).toContainText('In seed 3 the ring finds the narrow hill at iteration 7');
  await page.getByTestId('load-preset').click();
  await expect(page.getByTestId('reset-notice')).toContainText('Loading the preset “Two peaks: the ring” restarts the run from iteration 0');
  await restart(page);
  await expect(page.locator('#brand .s')).toHaveText('Preset: Two peaks: the ring');
  await expect(drawer.getByLabel(/^Topology/)).toHaveValue('ring');
  await expect(drawer.getByLabel(/^Seed/)).toHaveValue('3');

  const run = createRun(psoAlgorithm, { setup: ring.setup, params: ring.params, seed: ring.seed });
  for (let k = 0; k < 7; k++) run.forwardCycle();
  const best = (run.snapshot(7).state as PsoState).best.fitness;
  await page.getByRole('button', { name: 'Close parameters' }).click();
  for (let k = 0; k < 7; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText(`Iteration 7 of 100 complete · best so far f = ${Number(best.toPrecision(3))}`);
  expect(best).toBeGreaterThan(0.9);
});
