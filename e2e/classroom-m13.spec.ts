import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { restart, url } from './pso-support';

const shots = resolve('.scratch/milestone-13-pso/screenshots');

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

test('the thirteenth classroom scenario: a particle’s move, the swarm against the ring, and the settings that break it', async ({ page }) => {
  test.setTimeout(240_000);
  mkdirSync(shots, { recursive: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(url);
  await page.getByRole('button', { name: 'Projector mode' }).click();
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Particle swarm optimisation/ }).click();
  await restart(page);

  // one particle's move in iteration 2: inertia, the cognitive pull and the social pull, head to tail
  await load(page, 'Two peaks: the standard swarm');
  await page.keyboard.press('g');
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('moving · particle 3 of 20');
  await shot(page, 'classroom-1-a-move');

  // its evaluation: better than its personal best, or not
  await page.keyboard.press('Shift+ArrowRight');
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('evaluating · particle 3 of 20');
  await shot(page, 'classroom-2-an-evaluation');

  // the share: whom everyone follows now
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await shot(page, 'classroom-3-the-share');

  // the swarm settles on the broad hill
  await toEnd(page);
  await shot(page, 'classroom-4-settled-on-the-broad-hill');

  // the ring keeps searching, and finds the narrow hill at iteration 7
  await load(page, 'Two peaks: the ring');
  await page.getByTestId('pso-trails').check();
  await page.getByTestId('pso-trails').blur();
  for (let k = 0; k < 7; k++) await page.keyboard.press('g');
  await page.keyboard.press('ArrowRight');
  await shot(page, 'classroom-5-the-ring-at-iteration-8');

  // w = 1 lets the swarm fly apart
  await load(page, 'Two peaks: w = 1, let it fly');
  for (let k = 0; k < 12; k++) await page.keyboard.press('g');
  await expect(page.getByTestId('pso-outside')).toContainText('11 outside the bounds');
  await shot(page, 'classroom-6-flying-apart');

  // Himmelblau's four minima: the ring holds them all
  await load(page, 'Himmelblau: the ring');
  for (let k = 0; k < 20; k++) await page.keyboard.press('g');
  await shot(page, 'classroom-7-four-minima-held');

  // social only on Rastrigin stops in a hollow
  await load(page, 'Rastrigin: social only');
  await toEnd(page);
  await expect(page.locator('#gen')).toContainText('best so far f = 0.995');
  await shot(page, 'classroom-8-stopped-in-a-hollow');

  // the drawer, with a preset's words
  await page.getByRole('button', { name: /Parameters/ }).click();
  await shot(page, 'classroom-9-the-drawer');
  await page.getByRole('button', { name: 'Close parameters' }).click();

  // and at the size of a student's laptop, in the dark
  await load(page, 'Two peaks: w falling, c₁ = c₂ = 2');
  for (let k = 0; k < 3; k++) await page.keyboard.press('g');
  for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowRight');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Dark theme' }).click();
  await shot(page, 'classroom-10-1366x768-dark');
});
