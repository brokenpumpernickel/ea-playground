import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const url = pathToFileURL(resolve('dist/index.html')).href;
const button = (page: Page) => page.getByTestId('problem-button');
const choose = async (page: Page, name: RegExp) => {
  await button(page).click();
  await page.getByRole('menuitemradio', { name }).click();
  await page.getByRole('button', { name: 'Restart and apply' }).click();
};

test.beforeEach(async ({ page }) => {
  await page.goto(url);
});

test('choosing Cartesian GP asks first, then shows its own screen', async ({ page }) => {
  await page.keyboard.press('g');
  await button(page).click();
  await page.getByRole('menuitemradio', { name: /Cartesian GP/ }).click();
  await expect(page.getByTestId('reset-notice')).toHaveText('Switching to the problem Cartesian GP restarts the run from generation 0 and discards the 1 recorded generation (1).');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(button(page)).toHaveText(/Goldberg x²/);

  await choose(page, /Cartesian GP/);
  await expect(button(page)).toHaveText(/Cartesian GP/);
  await expect(button(page)).toBeFocused();
  await expect(page.getByTestId('problem-chip')).toHaveText('x⁴ + x³ + x² + x');
  await expect(page.getByTestId('ribbon').locator('li')).toHaveText([/Mutation/, /Evaluation/, /Selection/]);
  await expect(page.locator('#gen')).toContainText('Generation 0');
  await expect(page.locator('#gen')).toContainText('initial program');
  await expect(page.getByTestId('seed')).toHaveText('42');
});

test('stepping, playback, history and shortcuts drive the program; solved pauses it', async ({ page }) => {
  await choose(page, /Cartesian GP/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('being made · stage entered');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('micro-step 1 of 4');
  await expect(page.getByTestId('ribbon').locator('li[aria-current="step"]')).toContainText('Mutation');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#gen')).toContainText('micro-step 3 of 4');
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('complete · limit 2000');
  // the GA's own keys do nothing here
  await page.keyboard.press('f');
  await page.keyboard.press('e');

  await page.getByRole('slider', { name: 'Playback speed' }).fill('3');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#statusline')).toHaveText('Paused · stop criterion: solved', { timeout: 20000 });
  await expect(page.locator('#gen')).toContainText('Generation 229');
  const scrub = page.getByTestId('scrub');
  await scrub.focus();
  await page.keyboard.press('Home');
  await expect(scrub).toHaveAttribute('aria-valuetext', 'Generation 0, initial program');
  await page.getByRole('button', { name: 'Return to live' }).click();
  await expect(scrub).toHaveAttribute('data-cycle', '229');
});

test('switching back to a GA problem asks, and opens it afresh', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await choose(page, /Cartesian GP/);
  await page.keyboard.press('g');
  await button(page).click();
  await page.getByRole('menuitemradio', { name: /Knapsack/ }).click();
  await expect(page.getByTestId('reset-notice')).toHaveText('Switching to the problem Knapsack restarts the run from generation 0 and discards the 1 recorded generation (1).');
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  await expect(button(page)).toHaveText(/Knapsack/);
  await expect(page.getByTestId('ribbon').locator('li')).toHaveCount(6);
  await expect(page.getByRole('table', { name: /^Population · generation 0$/ })).toBeVisible();
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('Generation 1');
  await choose(page, /Cartesian GP/);
  await expect(page.locator('#gen')).toContainText('Generation 0');
  await choose(page, /Goldberg/);
  await expect(button(page)).toHaveText(/Goldberg x²/);
  expect(errors).toEqual([]);
});
