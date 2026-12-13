import { expect, test } from '@playwright/test';
import { acoAlgorithm, acoDefaults, acoSetupOf, replayIteration } from '../src/engine';
import { createRun } from '../src/run';
import { landingChances } from '../src/ui/aco/grid-model';
import { openAco, restart } from './aco-support';

const grid = acoSetupOf('grid', 'two-peaks');
const params = acoDefaults(grid).params;

test('the grid: 41 bars on each axis, the ant’s x lit once chosen, and the landing rings follow the engine', async ({ page }) => {
  await openAco(page, 'grid');
  await expect(page.getByTestId('aco-xbar')).toHaveCount(41);
  await expect(page.getByTestId('aco-ybar')).toHaveCount(41);
  for (let k = 0; k < 4; k++) await page.keyboard.press('g');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('ant 1 of 20 · x chosen');

  // the engine's run to the same place: iteration 5, ant 1 has chosen x
  const run = createRun(acoAlgorithm, { setup: grid, params, seed: 1 });
  for (let k = 0; k < 5; k++) run.forwardCycle();
  const before = run.snapshot(4).state;
  const choice = run.events(5).find((e) => e.kind === 'choice')!;
  if (choice.kind !== 'choice') throw new Error('no choice');
  await expect(page.locator('[data-testid="aco-xbar"].pick')).toHaveCount(1);
  await expect(page.getByTestId('aco-step')).toContainText(`x = ${(-5 + choice.chosen * 0.25).toFixed(2).replace('-', '−')}`);

  await expect(page.getByTestId('aco-ring')).toHaveCount(0);
  await page.getByTestId('aco-overlay').check();
  const so = replayIteration(grid, before, run.events(5).filter((e) => e.kind !== 'setup').slice(0, 1));
  const shown = landingChances({ setup: grid, params, so }).filter((c) => c.share >= 0.05);
  expect(shown.length).toBeGreaterThan(0);
  await expect(page.getByTestId('aco-ring')).toHaveCount(shown.length);
  await page.getByTestId('aco-overlay').uncheck();
  await expect(page.getByTestId('aco-ring')).toHaveCount(0);
});

test('another function from the list restarts with its own settings', async ({ page }) => {
  await openAco(page, 'grid');
  await page.keyboard.press('g');
  await page.getByTestId('aco-function').selectOption('rastrigin');
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the function restarts the run from iteration 0');
  await restart(page);
  await expect(page.getByTestId('aco-function')).toHaveValue('rastrigin');
  await expect(page.locator('#gen')).toContainText('Iteration 0 of 50');
  await expect(page.locator('#aco-solution-title')).toHaveText('The grid');
  await page.getByTestId('aco-example').selectOption('tsp');
  await restart(page);
  await expect(page.getByTestId('problem-chip')).toHaveText('TSP');
});
