import { expect, test } from '@playwright/test';
import { openAco, restart, url } from './aco-support';

test('choosing ant colony optimisation asks first, then shows its own screen', async ({ page }) => {
  await page.goto(url);
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Ant colony optimisation/ }).click();
  await expect(page.getByTestId('reset-notice')).toHaveText('Switching to the problem Ant colony optimisation restarts the run from generation 0. Nothing recorded will be lost.');
  await restart(page);
  await expect(page.getByTestId('problem-button')).toHaveText(/Ant colony optimisation/);
  await expect(page.getByTestId('problem-chip')).toHaveText('TSP');
  await expect(page.getByTestId('ribbon').locator('li')).toHaveText([/Ants build/, /Evaporate/, /Deposit/]);
  await expect(page.locator('#gen')).toHaveText(/Iteration 0 of 100\s*the starting pheromone/);
  await expect(page.getByRole('button', { name: 'Ant', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Iteration', exact: true })).toBeVisible();
});

test('the three buttons step a choice, an ant and an iteration; the history and stop follow', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('ant 1 of 14 · starts at city 1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('ant 1 of 14 · choice 1 of 13');
  await expect(page.getByTestId('ribbon').locator('li[aria-current="step"]')).toContainText('Ants build');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('#gen')).toContainText('choice 13 of 13');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('#gen')).toContainText('ant 2 of 14 · choice 13 of 13');
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText(/complete · best so far [\d,]+/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#gen')).toContainText('deposit 13 of 14');
  await expect(page.getByTestId('ribbon').locator('li[aria-current="step"]')).toContainText('Deposit');

  const scrub = page.getByTestId('scrub');
  await scrub.focus();
  await page.keyboard.press('Home');
  await expect(scrub).toHaveAttribute('aria-valuetext', 'Iteration 0, the starting pheromone');
  await page.getByRole('slider', { name: 'Playback speed' }).fill('3');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#statusline')).toHaveText('Paused · stop criterion: iteration limit', { timeout: 30000 });
  await expect(page.locator('#gen')).toContainText('Iteration 100 of 100');
});

test('the example list switches to the grid, and the menu leaves for another problem', async ({ page }) => {
  await openAco(page, 'grid');
  await expect(page.getByTestId('problem-button')).toContainText('Ant colony optimisation');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('#gen')).toContainText('ant 1 of 20 · y chosen');
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Simulated annealing/ }).click();
  await expect(page.getByTestId('reset-notice')).toHaveText('Switching to the problem Simulated annealing restarts the run from iteration 0 and discards the 1 recorded iteration (1).');
  await restart(page);
  await expect(page.getByTestId('problem-button')).toHaveText(/Simulated annealing/);
});
