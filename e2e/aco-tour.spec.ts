import { expect, test } from '@playwright/test';
import { acoAlgorithm, acoDefaults, acoSetupOf } from '../src/engine';
import { createRun } from '../src/run';
import { iterationScale } from '../src/ui/aco/tour-model';
import { openAco, restart } from './aco-support';

const burma = acoSetupOf('tsp', { instance: 'burma14', n: 10, seed: 1 });

test('the map draws every road at the start, and the ant’s tour so far as it builds', async ({ page }) => {
  await openAco(page);
  const map = page.getByTestId('aco-map-picture');
  await expect(map.locator('line.edge')).toHaveCount(91);
  await expect(page.getByTestId('aco-matrix').locator('rect.cell:not(.self)')).toHaveCount(14 * 13);
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  // the start and three choices: four cities so far
  await expect(page.getByTestId('aco-walk')).toHaveAttribute('points', /^(\S+ ){3}\S+$/);
  await expect(map.locator('circle.city.here')).toHaveCount(1);
});

test('pointing at a road lights it in the matrix, and a cell lights the road', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('g');
  const matrix = page.getByTestId('aco-matrix');
  await matrix.locator('rect.cell[data-from="2"][data-to="5"]').hover();
  await expect(page.getByTestId('aco-matrix-note')).toHaveText(/^τ\(3, 6\) = [\d.]+$/);
  await expect(matrix.locator('rect.cell.hot')).toHaveCount(2);
  await expect(page.getByTestId('aco-map-picture').locator('line.edge.hot')).toHaveCount(1);
  // drawn over every other line, the depositing tour's included, and under the cities
  const order = await page.getByTestId('aco-map-picture').evaluate((svg) => {
    const all = [...svg.querySelectorAll('line, polyline, circle')];
    return { hot: all.indexOf(svg.querySelector('line.edge.hot')!), lines: Math.max(...[...svg.querySelectorAll('line.edge:not(.hot), polyline')].map((el) => all.indexOf(el))), city: all.indexOf(svg.querySelector('circle.city')!) };
  });
  expect(order.hot).toBeGreaterThan(order.lines);
  expect(order.hot).toBeLessThan(order.city);
  await page.mouse.move(5, 1000);
  await expect(page.getByTestId('aco-matrix-note')).toHaveText('14 × 14, one value per road');
  // and the other way: the road from city 5 to city 10, the map's longest, is pointed at on the map
  const map = page.getByTestId('aco-map-picture');
  const five = (await map.locator('circle.city').nth(4).boundingBox())!;
  const ten = (await map.locator('circle.city').nth(9).boundingBox())!;
  await page.mouse.move((five.x + ten.x + five.width) / 2, (five.y + ten.y + five.height) / 2);
  await expect(page.getByTestId('aco-matrix-note')).toHaveText(/^τ\(5, 10\) = [\d.]+$/);
  await expect(matrix.locator('rect.cell.hot')).toHaveCount(2);
  await expect(matrix.locator('rect.cell.hot[data-from="4"][data-to="9"]')).toHaveCount(1);
});

test('every cell shows the engine’s pheromone against the iteration’s scale, and a deposit marks its tour', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  const run = createRun(acoAlgorithm, { setup: burma, params: acoDefaults(burma).params, seed: 1 });
  run.forwardCycle();
  run.forwardCycle();
  const tau = run.snapshot(2).state.tau;
  const scale = iterationScale(burma, run.snapshot(1).state, run.events(2));
  const shares = await page.getByTestId('aco-matrix').locator('rect.cell:not(.self)').evaluateAll((cells) => cells.map((c) => [Number(c.getAttribute('data-from')), Number(c.getAttribute('data-to')), Number(c.getAttribute('fill-opacity'))]));
  for (const [from, to, opacity] of shares) expect(opacity).toBeCloseTo(0.04 + 0.96 * (tau[from! * 14 + to!]! / scale), 3);

  // back to the first deposit of iteration 2: its tour on the map and its 14 roads, both ways, in the matrix
  for (let k = 0; k < 13; k++) await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#gen')).toContainText('deposit 1 of 14');
  await expect(page.getByTestId('aco-depositing')).toBeVisible();
  await expect(page.getByTestId('aco-matrix').locator('rect.cell.dep')).toHaveCount(28);
});

test('another map asks first, then starts again with its own ants', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('g');
  await page.getByTestId('aco-map').selectOption('ulysses16');
  await expect(page.getByTestId('reset-notice')).toHaveText('Changing the map restarts the run from iteration 0 and discards the 1 recorded iteration (1).');
  await restart(page);
  await expect(page.getByTestId('aco-map-picture').locator('circle.city')).toHaveCount(16);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('ant 1 of 16');
});
