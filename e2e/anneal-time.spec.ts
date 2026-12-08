import { expect, test, type Page } from '@playwright/test';
import { annealAlgorithm, annealDefaults, type AnnealSetup } from '../src/engine';
import { createRun } from '../src/run';
import { openAnneal } from './anneal-support';

const setup: AnnealSetup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] };
const reference = (blocks: number) => {
  const run = createRun(annealAlgorithm, { setup, params: annealDefaults(setup).params, seed: 1 });
  for (let k = 0; k < blocks; k++) run.forwardCycle();
  return run;
};

const blocks = async (page: Page, times: number) => {
  for (let k = 0; k < times; k++) await page.keyboard.press('g');
};
/** Where the cursor line stands, as a part of the axis. */
const cursorAt = async (page: Page) => {
  const x = Number(await page.getByTestId('sa-cursor').getAttribute('x1'));
  return (x - 70) / (1238 - 70);
};

test.beforeEach(async ({ page }) => {
  await openAnneal(page);
});

test('the curve and the pictures follow the run, with the values of the engine', async ({ page }) => {
  const pictures = page.getByTestId('sa-picture');
  await expect(pictures).toHaveCount(1);
  await blocks(page, 40);
  const run = reference(40);
  await expect(pictures).toHaveCount(3);
  await expect(pictures.locator('.when')).toHaveText(['0 moves', '30,000 moves', '40,000 moves']);
  await expect(pictures.locator('.what')).toHaveText([0, 30, 40].map((k) => run.snapshot(k).state.value.toFixed(3)));
  await expect(pictures.nth(2)).toHaveAttribute('aria-current', 'true');
  await expect(pictures.nth(0).locator('circle.pt')).toHaveCount(142);
  // one corner for each block and one for the start
  const d = (await page.getByTestId('sa-now').getAttribute('d'))!;
  expect(d.match(/[ML]/g)).toHaveLength(41);
  expect(await cursorAt(page)).toBeCloseTo(40 / 300, 3);
  await expect(page.getByTestId('sa-best')).toHaveCount(0);
  expect((await page.getByTestId('sa-share-better').getAttribute('d'))!.match(/Z/g)).toHaveLength(40);
});

test('a picture and the chart move the cursor, and the curve ends at the cursor', async ({ page }) => {
  await blocks(page, 40);
  await page.getByRole('button', { name: /^Go to block 30:/ }).click();
  await expect(page.locator('#gen')).toContainText('Block 30 of 300');
  await expect(page.getByTestId('sa-picture').nth(1)).toHaveAttribute('aria-current', 'true');
  expect((await page.getByTestId('sa-now').getAttribute('d'))!.match(/[ML]/g)).toHaveLength(31);
  await expect(page.getByTestId('sa-average')).toHaveText(reference(30).snapshot(30).state.value.toFixed(3));
  // the newest block is still there to go back to
  await expect(page.getByTestId('sa-picture').locator('.when')).toHaveText(['0 moves', '30,000 moves', '40,000 moves']);

  const chart = (await page.getByTestId('sa-series').boundingBox())!;
  const at = (moves: number) => chart.x + ((70 + (moves / 300_000) * (1238 - 70)) / 1250) * chart.width;
  await page.mouse.click(at(12_000), chart.y + 60);
  await expect(page.locator('#gen')).toContainText('Block 12 of 300');
  await page.mouse.click(at(290_000), chart.y + 60);
  await expect(page.locator('#gen')).toContainText('Block 40 of 300');
});

test('the panel sits between the others and the history bar, with nothing cut off', async ({ page }) => {
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.getByRole('status')).toContainText('end of the schedule', { timeout: 15_000 });
  await expect(page.getByTestId('sa-picture')).toHaveCount(5);
  for (const projector of [false, true]) {
    if (projector) await page.getByRole('button', { name: 'Projector mode' }).click();
    const panel = (await page.locator('.sa-time').boundingBox())!;
    const above = (await page.locator('.sa-solution').boundingBox())!;
    const below = (await page.locator('.history').boundingBox())!;
    expect(panel.y).toBeGreaterThanOrEqual(above.y + above.height);
    expect(panel.y + panel.height).toBeLessThanOrEqual(below.y);
    for (const part of [page.getByTestId('sa-series'), page.getByTestId('sa-picture').first(), page.getByTestId('sa-picture').last()]) {
      const box = (await part.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(panel.x);
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
      expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height + 0.5);
    }
  }
});
