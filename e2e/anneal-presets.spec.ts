import { expect, test, type Page } from '@playwright/test';
import { openAnneal, restart } from './anneal-support';

const load = async (page: Page, name: string) => {
  await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).selectOption({ label: name });
  await page.getByTestId('load-preset').click();
  await expect(page.getByTestId('reset-notice')).toContainText(`Loading the preset “${name}”`);
  await restart(page);
};
const toEnd = async (page: Page) => {
  await page.getByRole('button', { name: 'Close parameters' }).click();
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#gen')).toContainText('complete', { timeout: 60_000 });
};

test.beforeEach(async ({ page }) => {
  await openAnneal(page, 'landscape');
});

test('shows a preset’s lesson and loads it', async ({ page }) => {
  await page.getByRole('button', { name: /Parameters/ }).click();
  await expect(page.getByTestId('drawer').getByLabel('Preset', { exact: true }).locator('option')).toHaveCount(7);
  await expect(page.getByTestId('preset-lookfor')).toContainText('40 end on the high peak');
  await page.getByRole('button', { name: 'Close parameters' }).click();
  await load(page, 'Two peaks: only better');
  const named = page.getByTitle(/started from this preset/);
  await expect(named).toHaveCount(1);
  await expect(named).toHaveText('Preset: Two peaks: only better');
  expect(await named.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(page.getByTestId('problem-chip')).toHaveText('Landscape');
  await toEnd(page);
  await expect(page.getByTestId('sa-walker-card').first()).toContainText('0.600');
});

test('shows on screen what the annealing preset says', async ({ page }) => {
  await load(page, 'Two peaks: annealing');
  await toEnd(page);
  await expect(page.getByTestId('sa-walker-card').first()).toContainText('0.991');
});

test('shows on screen what the tour presets say', async ({ page }) => {
  await load(page, 'berlin52: annealing');
  await toEnd(page);
  await expect(page.getByTestId('sa-tour-card').first()).toContainText('7,542');
  await load(page, 'berlin52: only better');
  await toEnd(page);
  await expect(page.getByTestId('sa-tour-card').first()).toContainText('8,055');
});

test('shows on screen what the star preset says', async ({ page }) => {
  await load(page, 'Dino to star');
  await toEnd(page);
  await expect(page.getByTestId('sa-average')).toHaveText('0.009');
  await expect(page.getByTestId('sa-stat').filter({ hasText: 'mean of x' })).toContainText('54.26');
});
