import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { restart, url } from './aco-support';

const shots = resolve('.scratch/milestone-12-ants/screenshots');

const load = async (page: Page, name: string) => {
  if (!(await page.getByTestId('drawer').count())) await page.getByRole('button', { name: /Parameters/ }).click();
  await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).selectOption({ label: name });
  await page.getByTestId('load-preset').click();
  await restart(page);
  await page.getByRole('button', { name: 'Close parameters' }).click();
  await expect(page.getByTitle(/started from this preset/)).toHaveText(`Preset: ${name}`);
};
const toEnd = async (page: Page) => {
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#gen')).toContainText('complete', { timeout: 60_000 });
};
const shot = (page: Page, name: string) => page.screenshot({ path: resolve(shots, `${name}.png`) });

test('the twelfth classroom scenario: ants on a tour, the update rules, and a grid', async ({ page }) => {
  test.setTimeout(240_000);
  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(url);
  await page.getByRole('button', { name: 'Projector mode' }).click();
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Ant colony optimisation/ }).click();
  await restart(page);

  // one ant's choice, early on: the pheromone is still even, the distance decides
  await load(page, 'burma14: all ants');
  await page.keyboard.press('g');
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('ant 1 of 14 · choice 3 of 13');
  await shot(page, 'classroom-1-a-choice');

  // the deposits of that iteration
  for (let k = 0; k < 14; k++) await page.keyboard.press('Shift+ArrowRight');
  for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('deposit 1 of 14');
  await shot(page, 'classroom-2-a-deposit');

  // seed 8 reaches the shortest tour at iteration 14; point at one of its roads
  for (let k = 0; k < 13; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('best so far 3,323');
  await page.getByTestId('aco-matrix').locator('rect.cell[data-from="0"][data-to="1"]').hover();
  await shot(page, 'classroom-3-shortest-tour-pointing');
  await page.mouse.move(5, 1070);

  // only the best so far deposits: the colony settles on one tour
  await load(page, 'burma14: best so far only');
  await toEnd(page);
  await expect(page.locator('#gen')).toContainText('best so far 3,461');
  await expect(page.getByTestId('aco-lambda-caption')).toContainText('now 2.00');
  await shot(page, 'classroom-4-best-so-far-settles');

  // the same seed with the bounds
  await load(page, 'burma14: best so far with MAX–MIN');
  await toEnd(page);
  await expect(page.locator('#gen')).toContainText('best so far 3,323');
  await shot(page, 'classroom-5-max-min');
  // its first clamp, the last step of iteration 1
  await page.getByTestId('aco-picture').first().click();
  await expect(page.getByTestId('aco-step')).toHaveAttribute('data-kind', 'clamp');
  await shot(page, 'classroom-6-the-bounds');

  // pheromone only and distance only
  await load(page, 'burma14: pheromone only (β = 0)');
  await toEnd(page);
  await expect(page.locator('#gen')).toContainText('best so far 4,380');
  await shot(page, 'classroom-7-pheromone-only');

  // a grid: x and y learnt apart
  await load(page, 'Two peaks: ranked, the empty corners');
  for (let k = 0; k < 13; k++) await page.keyboard.press('g');
  await page.getByTestId('aco-overlay').check();
  await shot(page, 'classroom-8-empty-corners');
  await load(page, 'Rastrigin: all ants');
  await toEnd(page);
  await expect(page.locator('#gen')).toContainText('best so far q = 0.985');
  await shot(page, 'classroom-9-rastrigin-spread');

  // berlin52 and the drawer's preset text
  await load(page, 'berlin52: all ants');
  await toEnd(page);
  await expect(page.locator('#gen')).toContainText('best so far 7,675');
  await page.getByRole('button', { name: /Parameters/ }).click();
  await shot(page, 'classroom-10-berlin52-drawer');
  await page.getByRole('button', { name: 'Close parameters' }).click();

  // and at the size of a student's laptop, in the dark
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await shot(page, 'classroom-11-1366x768-dark');
});
