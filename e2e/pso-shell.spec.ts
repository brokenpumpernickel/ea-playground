import { expect, test } from '@playwright/test';
import { openPso, restart, url } from './pso-support';

test('choosing particle swarm optimisation asks first, then shows its own screen', async ({ page }) => {
  await page.goto(url);
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Particle swarm optimisation/ }).click();
  await expect(page.getByTestId('reset-notice')).toHaveText('Switching to the problem Particle swarm optimisation restarts the run from generation 0. Nothing recorded will be lost.');
  await restart(page);
  await expect(page.getByTestId('problem-button')).toHaveText(/Particle swarm optimisation/);
  await expect(page.getByText('Two peaks · 20 particles · swarm · walls absorb')).toBeVisible();
  await expect(page.getByTestId('ribbon').locator('li')).toHaveText([/Move/, /Evaluate/, /Share/]);
  await expect(page.locator('#gen')).toHaveText(/Iteration 0 of 100\s*the swarm placed/);
  await expect(page.getByRole('button', { name: 'Stage', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Iteration', exact: true })).toBeVisible();
  for (const title of ['The landscape', 'Before the first iteration', 'Over time']) await expect(page.getByRole('heading', { name: title })).toBeVisible();
});

test('the three buttons step a particle, a stage and an iteration; the history and stop follow', async ({ page }) => {
  await openPso(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('every particle about to move');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('moving · particle 1 of 20');
  await expect(page.getByTestId('ribbon').locator('li[aria-current="step"]')).toContainText('Move');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('#gen')).toContainText('moving · particle 20 of 20');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('#gen')).toContainText('evaluating · particle 20 of 20');
  await expect(page.getByTestId('ribbon').locator('li[aria-current="step"]')).toContainText('Evaluate');
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText(/complete · best so far f = [\d.]+/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#gen')).toContainText('evaluating · particle 20 of 20');

  const scrub = page.getByTestId('scrub');
  await scrub.focus();
  await page.keyboard.press('Home');
  await expect(scrub).toHaveAttribute('aria-valuetext', 'Iteration 0, the swarm placed');
  await page.getByRole('slider', { name: 'Playback speed' }).fill('3');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#statusline')).toHaveText('Paused · stop criterion: iteration limit', { timeout: 30000 });
  await expect(page.locator('#gen')).toContainText('Iteration 100 of 100');
});

test('the menu leaves for another problem, after asking', async ({ page }) => {
  await openPso(page);
  await page.keyboard.press('g');
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Ant colony optimisation/ }).click();
  await expect(page.getByTestId('reset-notice')).toHaveText('Switching to the problem Ant colony optimisation restarts the run from iteration 0 and discards the 1 recorded iteration (1).');
  await restart(page);
  await expect(page.getByTestId('problem-button')).toHaveText(/Ant colony optimisation/);
});
