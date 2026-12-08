import { expect, test, type Page } from '@playwright/test';
import { annealDefaults } from '../src/engine';
import { exampleSetups } from '../src/ui/anneal/examples';
import { annealConfigOf } from '../src/ui/anneal/link';
import { encodeConfig } from '../src/ui/run-config';
import { openAnneal, restart, url } from './anneal-support';

const openDrawer = async (page: Page) => {
  await page.getByRole('button', { name: /Parameters/ }).click();
  await expect(page.getByTestId('drawer')).toBeVisible();
};
const field = (page: Page, label: string | RegExp) => page.getByTestId('drawer').getByLabel(label, { exact: typeof label === 'string' });
const commit = async (page: Page, label: string, value: string) => {
  await field(page, new RegExp(`^${label}`)).fill(value);
  await field(page, new RegExp(`^${label}`)).press('Tab');
};

test('shows the running example’s own settings', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await openDrawer(page);
  await expect(field(page, /^Example/)).toHaveValue('landscape');
  await expect(field(page, /^Function/)).toHaveValue('two-peaks');
  await expect(field(page, /^Moves per block/)).toHaveValue('20');
  await expect(field(page, /^Start temperature/)).toHaveValue('0.3');
  await expect(field(page, /^Step size/)).toHaveValue('1');
  await expect(page.getByTestId('drawer').getByLabel(/^Kind of move/)).toHaveCount(0);
  await expect(page.getByTestId('apply-reset')).toBeDisabled();
});

test('applies a changed temperature from the next block', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await page.keyboard.press('g');
  await page.keyboard.press('ArrowRight');
  await openDrawer(page);
  await commit(page, 'Moves per block', '5');
  await expect(page.getByTestId('pending-sa-d-moves')).toContainText('20 → 5');
  await expect(page.locator('#gen')).toContainText('of 20');
  await page.getByRole('button', { name: 'Close parameters' }).click();
  await page.keyboard.press('g'); // ends this block
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('5 moves');
});

test('marks the temperature that waits for the next block', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await page.keyboard.press('ArrowRight');
  await openDrawer(page);
  await commit(page, 'Start temperature', '2');
  await expect(page.getByTestId('pending-sa-d-start-heat')).toContainText('0.3 → 2');
  await expect(page.getByTestId('pending-sa-d-end-heat')).toHaveCount(0);
  await expect(page.getByTestId('pending-sa-d-curve')).toHaveCount(0);
  await expect(page.locator('#gen')).toContainText('T = 0.3');
});

test('writes out the equation of the chosen cooling curve', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await openDrawer(page);
  const equation = page.getByTestId('sa-equation');
  await expect(equation.locator('sup')).toHaveText('u'); // geometric: a power of u
  await field(page, /^Cooling curve/).selectOption('smooth');
  await expect(equation).toContainText('2u² if u < ½');
  await field(page, /^Cooling curve/).selectOption('constant');
  await expect(equation).toContainText('The end value is not used.');
  // no temperature, no equation
  await field(page, /^Acceptance rule/).selectOption('greedy');
  await expect(equation).toHaveCount(0);
});

test('follows a change made on the screen', async ({ page }) => {
  await openAnneal(page, 'tsp');
  await openDrawer(page);
  await page.getByTestId('sa-tourmove').selectOption('swap');
  await expect(field(page, /^Kind of move/)).toHaveValue('swap');
});

test('refuses what cannot be run, and says why', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await openDrawer(page);
  await commit(page, 'Step size', '1000');
  await expect(page.getByTestId('drawer').getByRole('alert')).toContainText('at most 100');
  await expect(page.getByTestId('pending-sa-d-step')).toHaveCount(0);
});

test('restarts for another function, with that function’s temperatures', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await openDrawer(page);
  await field(page, /^Function/).selectOption('rastrigin');
  await expect(field(page, /^Start temperature/)).toHaveValue('10');
  await expect(page.getByTestId('reset-changes')).toHaveText('Changed: function.');
  // an edit now belongs to the new function and waits for its restart
  await commit(page, 'Moves per block', '7');
  await expect(page.locator('[data-testid^=pending-]')).toHaveCount(0);
  await page.getByTestId('apply-reset').click();
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the function restarts the run from block 0.');
  await restart(page);
  await expect(page.getByTestId('sa-function')).toHaveValue('rastrigin');
  await expect(page.locator('#gen')).toContainText('Block 0 of 200');
  await expect(page.locator('#gen')).toContainText('T = 10');
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('7 moves');
});

test('switches the example from the drawer', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await openDrawer(page);
  await field(page, /^Example/).selectOption('datasaurus');
  await expect(field(page, /^Seed/)).toHaveValue('1');
  await field(page, /^Target shape/).selectOption('circle');
  await page.getByTestId('apply-reset').click();
  await expect(page.getByTestId('reset-notice')).toContainText('the example');
  await restart(page);
  await expect(page.getByTestId('problem-chip')).toHaveText('Datasaurus');
  await expect(page.getByTestId('sa-target')).toHaveValue('circle');
});

test('copies a link that opens the same run, drawing included', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await openAnneal(page, 'datasaurus');
  await page.getByTestId('sa-target').selectOption('draw');
  const box = (await page.getByTestId('sa-plot').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.35, { steps: 8 });
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.7, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Use this shape' }).click();
  await restart(page);
  await page.keyboard.press('g');
  const shape = await page.getByTestId('sa-shape').getAttribute('d');
  const after = await page.getByTestId('sa-average').textContent();

  await openDrawer(page);
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('share-status')).toBeVisible();
  const shown = page.getByTestId('share-field');
  const link = (await shown.count()) ? await shown.inputValue() : await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('#v1.');
  expect(link.length).toBeLessThan(2000);

  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.getByTestId('problem-chip')).toHaveText('Datasaurus');
  await expect(page.getByTestId('sa-target')).toHaveValue('drawing');
  await expect(page.locator('#gen')).toContainText('Block 0 of 300');
  expect(await page.getByTestId('sa-shape').getAttribute('d')).toBe(shape);
  await page.keyboard.press('g');
  await expect(page.getByTestId('sa-average')).toHaveText(after!);
});

test('says what is wrong with a damaged link', async ({ page }) => {
  const config = annealConfigOf(exampleSetups.tsp, { ...annealDefaults(exampleSetups.tsp).params, movesPerBlock: 0 }, 3);
  await page.goto(url + encodeConfig(config));
  await expect(page.getByTestId('link-notice')).toContainText('The moves per block must be a whole number from 1 to 1,000.');
  // the usual defaults are open instead
  await expect(page.getByTestId('problem-button')).not.toHaveText(/Simulated annealing/);
});
