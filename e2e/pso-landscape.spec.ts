import { expect, test } from '@playwright/test';
import { followsOf, psoAlgorithm, psoDefaults, psoSetupOf, type PsoParams, type PsoSetup } from '../src/engine';
import { createRun } from '../src/run';
import { encodeConfig } from '../src/ui/run-config';
import { psoConfigOf } from '../src/ui/pso/link';
import { url } from './pso-support';

const open = async (page: import('@playwright/test').Page, setup: PsoSetup, params: PsoParams, seed: number) => {
  await page.goto(url + encodeConfig(psoConfigOf(setup, params, seed)));
  await expect(page.getByTestId('problem-button')).toHaveText(/Particle swarm optimisation/);
};

test("every particle, personal best and the best so far are at the engine's places", async ({ page }) => {
  const setup = psoSetupOf('rastrigin');
  const params = psoDefaults(setup).params;
  await open(page, setup, params, 4);
  for (let k = 0; k < 3; k++) await page.keyboard.press('g');
  const run = createRun(psoAlgorithm, { setup, params, seed: 4 });
  for (let k = 0; k < 3; k++) run.forwardCycle();
  const state = run.snapshot(3).state;
  const read = (testid: string) => page.getByTestId(testid).evaluateAll((els) => els.map((el) => [Number(el.getAttribute('data-x')), Number(el.getAttribute('data-y'))]));
  expect(await read('pso-particle')).toEqual(state.x.map((x) => [...x]));
  expect(await read('pso-pbest')).toEqual(state.p.map((p) => [...p]));
  expect(await read('pso-best')).toEqual([[...state.best.position]]);
  await expect(page.getByTestId('pso-follows')).toHaveCount(0);
  await expect(page.getByTestId('pso-landscape-sentence')).toContainText('Rastrigin (minimised: fitness = −f), brighter for better, with 20 particles');
});

test('on the ring, a dashed line to each personal best followed; trails when asked', async ({ page }) => {
  const setup = psoSetupOf('himmelblau');
  const params = { ...psoDefaults(setup).params, topology: 'ring' as const };
  await open(page, setup, params, 1);
  for (let k = 0; k < 6; k++) await page.keyboard.press('g');
  const run = createRun(psoAlgorithm, { setup, params, seed: 1 });
  for (let k = 0; k < 6; k++) run.forwardCycle();
  const follows = followsOf(run.snapshot(6).state.pf, 'ring');
  const expected = follows.flatMap((g, i) => (g === i ? [] : [[i, g]]));
  const drawn = await page.getByTestId('pso-follows').evaluateAll((els) => els.map((el) => [Number(el.getAttribute('data-from')), Number(el.getAttribute('data-to'))]));
  expect(drawn).toEqual(expected);
  await expect(page.getByTestId('pso-trail')).toHaveCount(0);
  await page.getByTestId('pso-trails').check();
  await expect(page.getByTestId('pso-trail')).toHaveCount(20);
});

test('a particle flying out is drawn on the edge, pointing where it is, and the key counts it', async ({ page }) => {
  const setup = psoSetupOf('two-peaks');
  const params = { ...psoDefaults(setup).params, inertia: 1, boundary: 'fly' as const };
  await open(page, setup, params, 1);
  for (let k = 0; k < 8; k++) await page.keyboard.press('g');
  const run = createRun(psoAlgorithm, { setup, params, seed: 1 });
  for (let k = 0; k < 8; k++) run.forwardCycle();
  const outside = run.snapshot(8).state.x.flatMap((x, i) => (Math.abs(x[0]) > 5 || Math.abs(x[1]) > 5 ? [i] : []));
  expect(outside.length).toBeGreaterThan(0);
  expect(await page.getByTestId('pso-out').evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-i'))))).toEqual(outside);
  await expect(page.getByTestId('pso-particle')).toHaveCount(20 - outside.length);
  await expect(page.getByTestId('pso-outside')).toHaveText(`▶ ${outside.length} outside the bounds, not evaluated`);
});

test('choosing another function asks first, then restarts on it', async ({ page }) => {
  const setup = psoSetupOf('two-peaks');
  await open(page, setup, psoDefaults(setup).params, 1);
  await page.keyboard.press('g');
  await page.getByTestId('pso-function').selectOption('rastrigin');
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the function restarts the run from iteration 0');
  await expect(page.getByTestId('pso-function')).toHaveValue('two-peaks');
  await page.getByRole('button', { name: 'Restart and apply' }).click();
  await expect(page.getByTestId('pso-function')).toHaveValue('rastrigin');
  await expect(page.locator('#gen')).toContainText('Iteration 0 of 100');
});
