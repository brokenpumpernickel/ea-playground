import { expect, test, type Page } from '@playwright/test';
import { cgpDefaultParams } from '../src/engine';
import { encodeConfig } from '../src/ui/run-config';
import { openCgp, url } from './cgp-support';

const openDrawer = async (page: Page) => {
  await page.getByRole('button', { name: /Parameters/ }).click();
  await expect(page.getByTestId('drawer')).toBeVisible();
};
const link = (config: object) => url + encodeConfig(config as never);

test('a new task and grid restart the run, after asking', async ({ page }) => {
  await openCgp(page);
  await page.getByRole('button', { name: 'Generation', exact: true }).click();
  await openDrawer(page);
  await expect(page.getByTestId('apply-reset')).toBeDisabled();
  await expect(page.getByLabel('XOR gate')).toHaveCount(0); // a curve has no gates
  await page.getByLabel('Task').selectOption('parity');
  await page.getByLabel('XOR gate').uncheck();
  await page.getByLabel('Columns').fill('4');
  await expect(page.getByTestId('reset-changes')).toHaveText('Changed: Task, Columns, XOR gate.');
  await page.getByTestId('apply-reset').click();
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the task, the columns and the XOR gate restarts the run from generation 0');
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  await expect(page.getByTestId('cgp-graph')).toBeVisible();
  await expect(page.locator('[data-testid="problem-button"]')).toContainText('Cartesian GP');
  await expect(page.getByText('3-bit even parity').first()).toBeVisible();
  // 3 rows × 4 columns
  await expect(page.getByTestId('cgp-graph').locator('[data-node]')).toHaveCount(12);
});

test('the evolution settings wait for the next generation and say so', async ({ page }) => {
  await openCgp(page);
  await openDrawer(page);
  await page.getByLabel(/Children per generation/).fill('8');
  await page.getByLabel(/Children per generation/).press('Tab');
  await expect(page.getByTestId('pending-cgp-children')).toHaveText('pending · 4 → 8');
  await page.getByLabel('Accept equally good children').uncheck();
  await expect(page.getByTestId('pending-cgp-accept-equal')).toBeVisible();
  await page.getByRole('button', { name: 'Close parameters' }).click();
  await page.getByRole('button', { name: 'Generation', exact: true }).click();
  await expect(page.locator('[data-child]')).toHaveCount(8);
});

test('a value that cannot be used is said and not applied', async ({ page }) => {
  await openCgp(page);
  await openDrawer(page);
  await page.getByLabel('Mutation probability, per gene').fill('3');
  await page.getByLabel('Mutation probability, per gene').press('Tab');
  await expect(page.getByRole('alert')).toHaveText('The mutation probability must be a number from 0 to 1.');
  await expect(page.getByTestId('pending-cgp-probability')).toHaveCount(0);
  await expect(page.getByTestId('apply-reset')).toBeDisabled();
});

test('Escape closes the drawer and returns to its button', async ({ page }) => {
  await openCgp(page);
  await openDrawer(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('drawer')).toHaveCount(0);
  await expect(page.locator('#open-params')).toBeFocused();
});

test('a copied link opens the same run', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openCgp(page);
  await openDrawer(page);
  await page.getByRole('textbox', { name: 'Seed' }).fill('7');
  await page.getByTestId('apply-reset').click();
  const confirm = page.getByRole('button', { name: 'Restart and apply' });
  if (await confirm.isVisible()) await confirm.click();
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('share-status')).toBeVisible();
  const field = page.getByTestId('share-field');
  const copied = (await field.count()) ? await field.inputValue() : await page.evaluate(() => navigator.clipboard.readText());
  const other = await context.newPage();
  await other.goto(copied);
  await expect(other.getByTestId('cgp-graph')).toBeVisible();
  await openDrawer(other);
  await expect(other.getByRole('textbox', { name: 'Seed' })).toHaveValue('7');
});

test('a link to a circuit opens it paused at generation 0', async ({ page }) => {
  await page.goto(link({ v: 1, problem: 'cgp', setup: { task: 'full-adder', rows: 5, cols: 10, xor: false }, params: { ...cgpDefaultParams, children: 8 }, seed: 5 }));
  await expect(page.getByTestId('cgp-graph').locator('[data-node]')).toHaveCount(50);
  await expect(page.getByText('Full adder').first()).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
});

test('a bad CGP link is said in words and the usual start opens', async ({ page }) => {
  await page.goto(link({ v: 1, problem: 'cgp', setup: { task: 'quartic', rows: 40, cols: 6, xor: true }, params: cgpDefaultParams, seed: 5 }));
  await expect(page.getByText('Rows must be a whole number from 1 to 5.')).toBeVisible();
  await expect(page.getByTestId('cgp-graph')).toHaveCount(0);
});

test('a preset says what it shows, and loading it gives the run its text describes', async ({ page }) => {
  await openCgp(page);
  await openDrawer(page);
  await page.getByLabel('Preset').selectOption({ label: 'Drift off: only better' });
  await expect(page.getByTestId('preset-lookfor')).toContainText('1 wrong bit at generation 300');
  await page.getByTestId('load-preset').click();
  await expect(page.getByTestId('reset-notice')).toContainText('Loading the preset “Drift off: only better”');
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  await expect(page.getByTestId('seed')).toHaveText('23');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.getByTestId('cgp-who')).toBeVisible();
  await expect(page.getByText('Generation 2000').first()).toBeVisible();
  await expect(page.getByText('1 wrong bit').first()).toBeVisible();
});
