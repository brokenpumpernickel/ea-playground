import { expect, test, type Page } from '@playwright/test';
import { annealAlgorithm, annealDefaults, landscapeFunctionInfo, type AnnealSetup } from '../src/engine';
import { createRun } from '../src/run';
import { openAnneal, restart } from './anneal-support';

const setup: AnnealSetup = { problem: 'landscape', function: 'two-peaks' };
const reference = (blocks: number) => {
  const run = createRun(annealAlgorithm, { setup, params: annealDefaults(setup).params, seed: 7 });
  for (let k = 0; k < blocks; k++) run.forwardCycle();
  return run;
};
const press = async (page: Page, key: string, times = 1) => {
  for (let k = 0; k < times; k++) await page.keyboard.press(key);
};
/** The places both pictures give a mark, which must be one and the same. */
const placeOf = async (page: Page, mark: string) => {
  const read = (picture: string) =>
    page.getByTestId(picture).locator(`[data-mark=${mark}]`).evaluate((e) => [Number(e.getAttribute('data-x')), Number(e.getAttribute('data-y'))]);
  const heat = await read('heat-overlay');
  expect(await read('surface-overlay')).toEqual(heat);
  return heat;
};

test.beforeEach(async ({ page }) => {
  await openAnneal(page, 'landscape');
});

test('opens on one walker on two peaks, to be made large', async ({ page }) => {
  await expect(page.getByTestId('problem-chip')).toHaveText('Landscape');
  await expect(page.locator('#gen')).toContainText('Block 0 of 100');
  await expect(page.getByTestId('heatmap')).toHaveAttribute('data-function', 'two-peaks');
  await expect(page.getByTestId('surface')).toHaveAttribute('data-function', 'two-peaks');
  await expect(page.getByTestId('sa-walker-card').first()).toContainText('make it large');
  const start = reference(0).snapshot(0).state.solution;
  expect(await placeOf(page, 'walker')).toEqual(start.kind === 'place' ? [...start.at] : []);
});

test('both pictures follow the walker through a proposal and the run', async ({ page }) => {
  const run = reference(5);
  await press(page, 'g', 4);
  await press(page, 'ArrowRight');
  const proposal = run.events(5)[0]!;
  if (!('phase' in proposal) || proposal.phase !== 'propose' || proposal.proposal.kind !== 'place') throw new Error('no proposal');
  expect(await placeOf(page, 'proposed')).toEqual([...proposal.proposal.to]);
  expect(await placeOf(page, 'walker')).toEqual([...proposal.proposal.from]);

  await press(page, 'g');
  const state = run.snapshot(5).state;
  if (state.solution.kind !== 'place' || state.best.solution.kind !== 'place') throw new Error('not places');
  expect(await placeOf(page, 'walker')).toEqual([...state.solution.at]);
  expect(await placeOf(page, 'best')).toEqual([...state.best.solution.at]);
  await expect(page.getByTestId('sa-walker-card').nth(1)).toContainText(state.best.value.toFixed(3));
  const places = 1 + [1, 2, 3, 4, 5].reduce((sum, k) => sum + run.snapshot(k).state.visited.length, 0);
  await expect(page.getByTestId('heat-overlay').locator('circle.dot')).toHaveCount(places);
  await expect(page.getByTestId('sa-walk-note')).toContainText(`the ${places} places`);
});

test('pointing at the heatmap reads x, y and f there', async ({ page }) => {
  const under = page.getByTestId('sa-under').locator('.v');
  await expect(under).toHaveText('—');
  const canvas = page.getByTestId('heatmap');
  const box = (await canvas.boundingBox())!;
  const [L, T, R, B] = (await canvas.getAttribute('data-plot'))!.split(',').map(Number) as [number, number, number, number];
  await page.mouse.move(box.x + 2 + (L + R) / 2, box.y + 2 + (T + B) / 2);
  const text = (await under.textContent())!;
  const [x, y, f] = [...text.replace(/−/g, '-').matchAll(/= (-?[\d.]+)/g)].map((m) => Number(m[1]));
  expect(Math.abs(x!)).toBeLessThan(0.05);
  expect(Math.abs(y!)).toBeLessThan(0.05);
  expect(f).toBeCloseTo(landscapeFunctionInfo['two-peaks'].objective(x!, y!), 2);
  await page.mouse.move(box.x - 20, box.y - 20);
  await expect(under).toHaveText('—');
});

test('another function asks first, brings its own length, and says which way is better', async ({ page }) => {
  await press(page, 'g');
  await page.getByTestId('sa-function').selectOption('rastrigin');
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the function');
  await expect(page.getByTestId('sa-function')).toHaveValue('two-peaks');
  await restart(page);
  await expect(page.getByTestId('sa-function')).toHaveValue('rastrigin');
  await expect(page.locator('#gen')).toContainText('Block 0 of 200');
  await expect(page.getByTestId('heatmap')).toHaveAttribute('data-function', 'rastrigin');
  await expect(page.getByTestId('sa-walker-card').first()).toContainText('make it small');
});

test('the surface turns, and the panel holds everything', async ({ page }) => {
  await press(page, 'g', 3);
  const walker = page.getByTestId('surface-overlay').locator('[data-mark=walker]');
  const before = await walker.getAttribute('cx');
  await page.getByTestId('surface-focus').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(walker).not.toHaveAttribute('cx', before!);
  await expect(page.locator('#gen')).toContainText('Block 3 of 100');

  for (const projector of [false, true]) {
    if (projector) await page.getByRole('button', { name: 'Projector mode' }).click();
    const panel = (await page.locator('.sa-solution').boundingBox())!;
    for (const part of [page.getByTestId('heatmap'), page.getByTestId('surface'), page.getByTestId('sa-under'), page.getByTestId('sa-walk-note'), page.getByTestId('sa-function')]) {
      const box = (await part.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(panel.x);
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width);
      expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height);
    }
  }
});
