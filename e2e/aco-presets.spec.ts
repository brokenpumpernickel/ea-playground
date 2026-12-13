import { expect, test, type Page } from '@playwright/test';
import { openAco, restart } from './aco-support';

const load = async (page: Page, name: string) => {
  await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).selectOption({ label: name });
  await page.getByTestId('load-preset').click();
  await expect(page.getByTestId('reset-notice')).toContainText(`Loading the preset “${name}”`);
  await restart(page);
  await page.getByRole('button', { name: 'Close parameters' }).click();
};

test('lists eight presets, and the brand line names a loaded one in full', async ({ page }) => {
  await openAco(page);
  await page.getByRole('button', { name: /Parameters/ }).click();
  await expect(page.getByTestId('drawer').getByLabel('Preset', { exact: true }).locator('option')).toHaveCount(8);
  await expect(page.getByTestId('preset-lookfor')).toContainText('6 find the shortest tour');
  await page.getByRole('button', { name: 'Close parameters' }).click();
  await load(page, 'burma14: best so far with MAX–MIN');
  const named = page.getByTitle(/started from this preset/);
  await expect(named).toHaveText('Preset: burma14: best so far with MAX–MIN');
  expect(await named.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
});

test('best so far only settles on 3,461 by iteration 10, and the bounds find 3,323 with the same seed', async ({ page }) => {
  await openAco(page);
  await load(page, 'burma14: best so far only');
  for (let k = 0; k < 10; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('Iteration 10 of 100');
  await expect(page.locator('#gen')).toContainText('best so far 3,461');
  await load(page, 'burma14: best so far with MAX–MIN');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#gen')).toContainText('Iteration 100 of 100', { timeout: 30_000 });
  await expect(page.locator('#gen')).toContainText('best so far 3,323');
  await expect(page.getByTestId('aco-lambda-note')).toHaveText('The bounds keep a chance on every road.');
});

test('the empty corners: at the end of iteration 13 the rings sit on four corners', async ({ page }) => {
  await openAco(page);
  await load(page, 'Two peaks: ranked, the empty corners');
  for (let k = 0; k < 13; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('Iteration 13 of 50');
  await page.getByTestId('aco-overlay').check();
  // the largest rings: the two good corners and the two empty ones that pair them the other way
  const ring = (at: string) => page.locator(`[data-testid="aco-ring"][data-at="${at}"]`);
  const radius = async (at: string) => Number(await ring(at).getAttribute('r'));
  const corners = ['2.75, 3.25', '−3.00, 3.25', '2.75, −2.25', '−3.00, −2.25'];
  for (const at of corners) await expect(ring(at)).toHaveCount(1);
  const smallest = Math.min(...(await Promise.all(corners.map(radius))));
  const others = await page.getByTestId('aco-ring').evaluateAll((rings, corners) => rings.filter((r) => !corners.includes(r.getAttribute('data-at')!)).map((r) => Number(r.getAttribute('r'))), corners);
  expect(Math.max(...others)).toBeLessThan(smallest / 2);
});
