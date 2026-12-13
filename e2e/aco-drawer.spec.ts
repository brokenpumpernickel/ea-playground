import { expect, test, type Page } from '@playwright/test';
import { acoAlgorithm, acoDefaults, acoSetupOf } from '../src/engine';
import { createRun } from '../src/run';
import { acoConfigOf } from '../src/ui/aco/link';
import { encodeConfig } from '../src/ui/run-config';
import { openAco, restart, url } from './aco-support';

const openDrawer = async (page: Page) => {
  await page.getByRole('button', { name: /Parameters/ }).click();
  await expect(page.getByTestId('drawer')).toBeVisible();
};
const field = (page: Page, label: RegExp) => page.getByTestId('drawer').getByLabel(label);
const commit = async (page: Page, label: RegExp, value: string) => {
  await field(page, label).fill(value);
  await field(page, label).press('Tab');
};

test('shows the run’s own settings, with τ0’s two defaults', async ({ page }) => {
  await openAco(page);
  await openDrawer(page);
  await expect(field(page, /^Map/)).toHaveValue('burma14');
  await expect(field(page, /^Ants/)).toHaveValue('14');
  await expect(field(page, /^Starting pheromone/)).toHaveValue(String(14 / 3841));
  await expect(page.locator('#aco-d-tau0-help')).toHaveText('On every road at the start. Default m / L_nn = 0.00364; with the MAX–MIN bounds, Q / (ρ · L_nn) = 0.000521.');
  await expect(field(page, /^Update rule/)).toHaveValue('all');
  await expect(field(page, /^n \(ranked/)).toHaveCount(0);
  await expect(page.getByTestId('apply-reset')).toBeDisabled();
  await page.getByTestId('aco-tau0-bounded').click();
  await expect(field(page, /^Starting pheromone/)).toHaveValue('0.0005207');
  await expect(page.getByTestId('reset-changes')).toHaveText('Changed: tau0.');
});

test('changes the rule and its n from the next iteration, marked as waiting', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('g');
  await page.keyboard.press('ArrowRight');
  await openDrawer(page);
  await field(page, /^Update rule/).selectOption('ranked');
  await expect(page.getByTestId('pending-aco-d-rule')).toBeVisible();
  await commit(page, /^n \(ranked/, '3');
  await expect(page.getByTestId('pending-aco-d-ranked')).toContainText('6 → 3');
  await commit(page, /^ρ/, '0');
  await expect(page.getByTestId('drawer').getByRole('alert')).toContainText('ρ must be a number above 0 and at most 1.');
  await commit(page, /^ρ/, '0.2');
  await expect(page.getByTestId('pending-aco-d-rho')).toContainText('0.5 → 0.2');
  await page.getByRole('button', { name: 'Close parameters' }).click();
  // iteration 2 was already made when the drawer opened, so the change applies from iteration 3
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('Iteration 2 of 100');
  await page.keyboard.press('ArrowRight');
  for (let k = 0; k < 14; k++) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight'); // evaporation
  await page.keyboard.press('ArrowRight'); // the deposits
  await expect(page.locator('#gen')).toContainText('Iteration 3 of 100');
  await expect(page.locator('#gen')).toContainText('4 deposits to make');
  await expect(page.getByTestId('aco-step')).toContainText('The 3 best ants of the iteration add 3, 2, …, 1 times Q / L, and the best so far 4 times (n best, ranked).');
});

test('restarts on another map with that map’s ants, keeping the rule; and on more ants moves τ0 with them', async ({ page }) => {
  await openAco(page);
  await openDrawer(page);
  await field(page, /^Update rule/).selectOption('elitist');
  await field(page, /^Ants/).fill('28');
  await field(page, /^Ants/).press('Tab');
  await expect(field(page, /^Starting pheromone/)).toHaveValue('0.00729');
  await expect(page.getByTestId('reset-changes')).toHaveText('Changed: ants, tau0.');
  await field(page, /^Map/).selectOption('ulysses16');
  await expect(field(page, /^Ants/)).toHaveValue('16');
  await expect(field(page, /^Update rule/)).toHaveValue('elitist');
  await expect(field(page, /^e \(weight/)).toHaveValue('16');
  await page.getByTestId('apply-reset').click();
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the map');
  await restart(page);
  await expect(page.getByTestId('aco-map')).toHaveValue('ulysses16');
  await expect(page.getByTestId('aco-map-picture').locator('circle.city')).toHaveCount(16);
});

test('switches to the grid from the drawer, with its own settings', async ({ page }) => {
  await openAco(page);
  await openDrawer(page);
  await field(page, /^Example/).selectOption('grid');
  await expect(field(page, /^Values per variable/)).toHaveValue('41');
  await expect(field(page, /^β/)).toHaveCount(0);
  await field(page, /^Function/).selectOption('rastrigin');
  await page.getByTestId('apply-reset').click();
  await restart(page);
  await expect(page.getByTestId('problem-chip')).toHaveText('Grid');
  await expect(page.getByTestId('aco-function')).toHaveValue('rastrigin');
});

test('a share link opens the same run', async ({ page }) => {
  const setup = acoSetupOf('grid', 'himmelblau');
  const params = { ...acoDefaults(setup).params, rule: 'iteration-best' as const, bounds: true, rho: 0.2 };
  const run = createRun(acoAlgorithm, { setup, params, seed: 9 });
  for (let k = 0; k < 3; k++) run.forwardCycle();
  const best = run.snapshot(3).state.best!.value;
  await page.goto(url + encodeConfig(acoConfigOf(setup, params, 9)));
  await expect(page.getByTestId('problem-chip')).toHaveText('Grid');
  await expect(page.getByTestId('aco-function')).toHaveValue('himmelblau');
  for (let k = 0; k < 3; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText(`best so far q = ${Number(best.toPrecision(3))}`);
  await openDrawer(page);
  await expect(field(page, /^Update rule/)).toHaveValue('iteration-best');
  await expect(field(page, /^MAX–MIN/)).toBeChecked();
  await expect(field(page, /^Seed/)).toHaveValue('9');
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('share-status')).toBeVisible();
});
