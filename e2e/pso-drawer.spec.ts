import { expect, test, type Page } from '@playwright/test';
import { psoAlgorithm, psoDefaults, psoSetupOf, type PsoState } from '../src/engine';
import { createRun } from '../src/run';
import { psoConfigOf } from '../src/ui/pso/link';
import { encodeConfig } from '../src/ui/run-config';
import { openPso, restart, url } from './pso-support';

const openDrawer = async (page: Page) => {
  await page.getByRole('button', { name: /Parameters/ }).click();
  await expect(page.getByTestId('drawer')).toBeVisible();
};
const field = (page: Page, label: RegExp) => page.getByTestId('drawer').getByLabel(label);
const commit = async (page: Page, label: RegExp, value: string) => {
  await field(page, label).fill(value);
  await field(page, label).press('Tab');
};
const sig = (v: number) => String(Number(v.toPrecision(3))).replace('-', '−');

test('shows the run’s own settings, refuses invalid ones in words, and restarts with more particles', async ({ page }) => {
  await openPso(page);
  await openDrawer(page);
  await expect(field(page, /^Function/)).toHaveValue('two-peaks');
  await expect(field(page, /^Particles/)).toHaveValue('20');
  await expect(field(page, /^w \(inertia\)/)).toHaveValue('0.7298');
  await expect(field(page, /^c₁/)).toHaveValue('1.49618');
  await expect(field(page, /^Topology/)).toHaveValue('swarm');
  await expect(page.getByTestId('drawer')).toContainText('Clerc’s constriction factor written as an inertia weight');
  await expect(page.getByTestId('apply-reset')).toBeDisabled();

  await field(page, /^Particles/).fill('1');
  await expect(page.getByTestId('drawer').getByRole('alert')).toContainText('The number of particles must be a whole number from 2 to 60.');
  await expect(page.getByTestId('apply-reset')).toBeDisabled();
  await field(page, /^Particles/).fill('30');
  await expect(page.getByTestId('reset-changes')).toHaveText('Changed: particles.');
  await page.getByTestId('apply-reset').click();
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the number of particles restarts the run from iteration 0');
  await restart(page);
  await expect(page.locator('#brand .s')).toContainText('30 particles');
  await expect(page.getByTestId('pso-particle')).toHaveCount(30);
});

test('changes w from the next iteration, marked as waiting', async ({ page }) => {
  await openPso(page);
  await page.keyboard.press('g');
  await page.keyboard.press('ArrowRight');
  await openDrawer(page);
  await commit(page, /^w \(inertia\)/, '3');
  await expect(page.getByTestId('drawer').getByRole('alert')).toContainText('w must be a number from 0 to 2.');
  await commit(page, /^w \(inertia\)/, '1.2');
  await expect(page.getByTestId('pending-pso-d-w')).toContainText('0.7298 → 1.2');
  await expect(page.getByTestId('drawer-warnings')).toContainText('With w at 1 or more and no speed limit');
  await page.getByRole('switch', { name: 'Use a speed limit' }).check();
  await expect(page.getByTestId('drawer-warnings')).toHaveCount(0);
  await expect(page.locator('#pso-d-vmax-help')).toContainText('vmax = 2 in each of x and y');
  // stopping within ε waits too, shown on its own row and not on the iterations'
  await page.getByRole('switch', { name: 'Stop within ε of the optimum' }).check();
  await expect(page.getByTestId('pending-pso-d-epsilon')).toContainText('off → 0.00100031');
  await expect(page.getByTestId('pending-pso-d-iterations')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close parameters' }).click();
  // iteration 2 was already made when the drawer opened, so the change applies from iteration 3
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('Iteration 2 of 100');
  await expect(page.getByTestId('pso-step')).toContainText('w = 0.7298');
  await page.keyboard.press('g');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('Iteration 3 of 100');
  await expect(page.getByTestId('pso-step')).toContainText('w = 1.2');
});

test('another function brings its own ε, and the parameters wait for its restart', async ({ page }) => {
  await openPso(page);
  await openDrawer(page);
  await field(page, /^Function/).selectOption('himmelblau');
  await expect(page.getByTestId('drawer')).toContainText('for the new function, from its restart');
  await page.getByRole('switch', { name: 'Stop within ε of the optimum' }).check();
  await commit(page, /^c₂/, '2');
  await expect(page.getByTestId('pending-pso-d-c2')).toHaveCount(0);
  await expect(page.getByTestId('reset-changes')).toHaveText('Changed: function.');
  await page.getByTestId('apply-reset').click();
  await restart(page);
  await expect(page.getByTestId('pso-function')).toHaveValue('himmelblau');
  // the drawer stays open through the restart, showing the new run
  await expect(page.getByTestId('drawer')).toBeVisible();
  await expect(field(page, /^c₂/)).toHaveValue('2');
  await expect(page.getByRole('switch', { name: 'Stop within ε of the optimum' })).toBeChecked();
});

test('a share link opens the same run', async ({ page }) => {
  const setup = psoSetupOf('himmelblau');
  const params = { ...psoDefaults(setup).params, topology: 'ring' as const, boundary: 'reflect' as const, vmax: 0.15 };
  const run = createRun(psoAlgorithm, { setup, params, seed: 9 });
  for (let k = 0; k < 3; k++) run.forwardCycle();
  const best = (run.snapshot(3).state as PsoState).best.fitness;
  await page.goto('about:blank');
  await page.goto(url + encodeConfig(psoConfigOf(setup, params, 9)));
  await expect(page.getByTestId('pso-function')).toHaveValue('himmelblau');
  for (let k = 0; k < 3; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText(`best so far f = ${sig(-best)}`);
  await openDrawer(page);
  await expect(field(page, /^Topology/)).toHaveValue('ring');
  await expect(field(page, /^Boundary rule/)).toHaveValue('reflect');
  await expect(page.getByRole('switch', { name: 'Use a speed limit' })).toBeChecked();
  await expect(field(page, /^Speed limit/)).toHaveValue('0.15');
  await expect(field(page, /^Seed/)).toHaveValue('9');
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('share-status')).toBeVisible();
});
