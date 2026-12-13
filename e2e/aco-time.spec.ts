import { expect, test } from '@playwright/test';
import { acoAlgorithm, acoDefaults, acoSetupOf } from '../src/engine';
import { createRun } from '../src/run';
import { openAco } from './aco-support';

// what the engine says the default burma14 run does in its first 12 iterations
const burma = acoSetupOf('tsp', { instance: 'burma14', n: 14, seed: 1 });
const run = createRun(acoAlgorithm, { setup: burma, params: acoDefaults(burma).params, seed: 1 });
for (let k = 0; k < 12; k++) run.forwardCycle();
const bestAt = (k: number) => Math.round(run.snapshot(k).state.best!.value).toLocaleString('en-US');

test('over time: the pictures are of iterations 1, 5, 10 and the last, with the engine’s best so far, and clicking one or a chart goes there', async ({ page }) => {
  await openAco(page);
  await expect(page.getByTestId('aco-value-chart')).toContainText('The chart starts after the first iteration.');
  await expect(page.getByTestId('aco-picture')).toHaveCount(0);
  for (let k = 0; k < 12; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('Iteration 12 of 100');
  const pictures = page.getByTestId('aco-picture');
  await expect(pictures).toHaveText([1, 5, 10, 12].map((k) => new RegExp(`iteration ${k}\\s*${bestAt(k)}`)));
  await expect(page.getByTestId('aco-value-chart')).toContainText('nearest neighbour 3,841');
  await expect(page.getByTestId('aco-value-chart')).toContainText('optimum 3,323');
  await expect(page.getByTestId('aco-lambda-caption')).toHaveText(`2 = settled on one tour · now ${run.snapshot(12).state.lambda.toFixed(2)}`);

  await pictures.nth(1).click();
  await expect(page.locator('#gen')).toContainText('Iteration 5 of 100');
  await expect(page.locator('#gen')).toContainText(`complete · best so far ${bestAt(5)}`);
  await expect(pictures.nth(1)).toHaveClass(/on/);

  // iteration 3 of 100 is the third hundredth of the chart's plot, which runs from x = 70 to 866 of 880
  const chart = page.getByTestId('aco-value-chart');
  const box = (await chart.boundingBox())!;
  await chart.click({ position: { x: ((70 + 2.5 * 7.96) / 880) * box.width, y: box.height / 2 } });
  await expect(page.locator('#gen')).toContainText('Iteration 3 of 100');
  // past the recorded iterations, nothing happens
  await chart.click({ position: { x: ((70 + 50.5 * 7.96) / 880) * box.width, y: box.height / 2 } });
  await expect(page.locator('#gen')).toContainText('Iteration 3 of 100');
});

test('over time on the grid: q against the best grid point, and pictures of the two rows', async ({ page }) => {
  await openAco(page, 'grid');
  for (let k = 0; k < 6; k++) await page.keyboard.press('g');
  await expect(page.getByTestId('aco-value-chart')).toContainText('q of the point · higher is better');
  await expect(page.getByTestId('aco-value-chart')).toContainText('best grid point, q = 1');
  await expect(page.getByTestId('aco-picture')).toHaveText([/iteration 1\s*q = 0\.\d+/, /iteration 5/, /iteration 6/]);
  await expect(page.getByTestId('aco-picture').first().locator('rect.cell')).toHaveCount(82);
  await expect(page.getByTestId('aco-lambda-caption')).toContainText('1 = settled on one point');
});
