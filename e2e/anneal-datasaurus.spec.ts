import { expect, test, type Page } from '@playwright/test';
import { annealAlgorithm, annealDefaults, cutToTwo, statisticsOf, type AnnealSetup, type XY } from '../src/engine';
import { createRun } from '../src/run';
import { openAnneal, restart } from './anneal-support';

const setup: AnnealSetup = { problem: 'datasaurus', target: 'star', start: 'dino', fit: true, drawing: [] };
const reference = (blocks: number) => {
  const run = createRun(annealAlgorithm, { setup, params: annealDefaults(setup).params, seed: 1 });
  for (let k = 0; k < blocks; k++) run.forwardCycle();
  return run;
};
/** The points on screen, back in data units (the picture covers −9 to 109 each way, wider than it is tall). */
const shown = async (page: Page): Promise<XY[]> =>
  page.locator('[data-testid=sa-plot] circle.pt').evaluateAll((circles) =>
    circles.map((c) => {
      const svg = c.closest('svg')!;
      const [width, height] = [Number(svg.getAttribute('width')), Number(svg.getAttribute('height'))];
      return [(Number(c.getAttribute('cx')) / width) * 118 - 9, ((height - Number(c.getAttribute('cy'))) / height) * 118 - 9] as const;
    }),
  );

test.beforeEach(async ({ page }) => {
  await openAnneal(page);
});

test('opens on the dinosaur with its statistics, and names its steps', async ({ page }) => {
  await expect(page.getByTestId('problem-chip')).toHaveText('Datasaurus');
  await expect(page.getByTestId('ribbon').locator('li')).toHaveText([/Propose/, /Judge/, /Statistics/, /Apply/]);
  await expect(page.locator('#gen')).toContainText('Block 0 of 300');
  await expect(page.getByTestId('sa-plot').locator('circle.pt')).toHaveCount(142);
  await expect(page.getByTestId('sa-stat').locator('.v')).toHaveText([/54\.26/, /47\.83/, /16\.76/, /26\.93/, /−0\.06/]);
  await expect(page.getByRole('button', { name: /^Step/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Move/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^1,000 moves/ })).toBeVisible();
  await expect(page.getByTestId('sa-selected')).toHaveCount(0);
  await page.getByText('Dinosaur: Alberto Cairo').click();
  await expect(page.getByText(/MIT License\. Copyright \(c\) 2022 datasauRus authors/)).toBeVisible();
});

test('a circle looks round and a star regular, large and in the small pictures', async ({ page }) => {
  const proportion = (selector: string) =>
    page.locator(selector).first().evaluate((path: SVGPathElement) => {
      const box = path.getBBox();
      return box.width / box.height;
    });
  for (const [target, wanted] of [['star', 1.05], ['circle', 1]] as const) {
    if (target !== 'star') {
      await page.getByTestId('sa-target').selectOption(target);
      await restart(page);
    }
    expect(await proportion('[data-testid=sa-shape]')).toBeCloseTo(wanted, 1);
    expect(await proportion('[data-testid=sa-picture] path.shape')).toBeCloseTo(wanted, 1);
  }
});

test('a statistic the move would change says so on one line, and the cards stay put', async ({ page }) => {
  const tops = () => page.getByTestId('sa-stat').evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
  await page.getByRole('button', { name: /Projector/ }).click();
  const projector = await tops();
  const hit = page.locator('[data-testid=sa-stat].hit');
  for (let k = 0; k < 200 && !(await hit.count()); k++) await page.keyboard.press('Shift+ArrowRight');
  await expect(hit.first().locator('.n')).toHaveText(/ would change$/);
  for (const label of await hit.locator('.n').all()) {
    expect(await label.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).fontSize))).toBeLessThan(2);
    expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  }
  (await tops()).forEach((top, k) => expect(Math.abs(top - projector[k]!)).toBeLessThan(3));
});

test('step, move and block drive the run, and the points are where the engine has them', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gen')).toContainText('move 1 of 1,000');
  await expect(page.getByTestId('ribbon').locator('li').nth(0)).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('sa-selected')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('ribbon').locator('li').nth(1)).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByTestId('ribbon').locator('li').nth(3)).toHaveAttribute('aria-current', 'step');
  for (let k = 0; k < 20; k++) await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('Block 20 of 300');

  const expected = reference(20).snapshot(20).state;
  if (expected.solution.kind !== 'points') throw new Error('not points');
  const points = await shown(page);
  points.forEach(([x, y], k) => {
    expect(x).toBeCloseTo(expected.solution.kind === 'points' ? expected.solution.points[k]![0] : NaN, 0);
    expect(y).toBeCloseTo(expected.solution.kind === 'points' ? expected.solution.points[k]![1] : NaN, 0);
  });
  await expect(page.getByTestId('sa-average')).toHaveText(expected.value.toFixed(3));
  expect(statisticsOf(expected.solution.points).map(cutToTwo)).toEqual([54.26, 47.83, 16.76, 26.93, -0.06]);
  await expect(page.getByTestId('sa-stat').locator('.v')).toHaveText([/54\.26/, /47\.83/, /16\.76/, /26\.93/, /−0\.06/]);
});

test('Run reaches the end of the schedule and says so; history and reset work', async ({ page }) => {
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.getByRole('status')).toContainText('Paused · stop criterion: end of the schedule', { timeout: 15_000 });
  await expect(page.locator('#gen')).toContainText('Block 300 of 300');
  await expect(page.locator('.history')).toContainText('recorded blocks 0–300');
  await expect(page.getByTestId('sa-average')).toHaveText(reference(300).snapshot(300).state.value.toFixed(3));
  const scrub = page.getByTestId('scrub');
  await scrub.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('#gen')).toContainText('Block 0 of 300');
  await expect(scrub).toHaveAttribute('aria-valuetext', 'Block 0, the starting points');
  await page.keyboard.press('End');
  await expect(page.locator('#gen')).toContainText('Block 300 of 300');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.locator('#gen')).toContainText('Block 0 of 300');
});

test('another target or start asks first', async ({ page }) => {
  const before = await page.getByTestId('sa-shape').getAttribute('d');
  await page.keyboard.press('g');
  await page.getByTestId('sa-target').selectOption('circle');
  await expect(page.getByTestId('reset-notice')).toHaveText('Changing the target restarts the run from block 0 and discards the 1 recorded block (1).');
  await expect(page.getByTestId('sa-target')).toHaveValue('star');
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect(await page.getByTestId('sa-shape').getAttribute('d')).toBe(before);
  await page.getByTestId('sa-target').selectOption('circle');
  await restart(page);
  await expect(page.getByTestId('sa-target')).toHaveValue('circle');
  expect(await page.getByTestId('sa-shape').getAttribute('d')).not.toBe(before);
  await page.getByTestId('sa-start').selectOption('cloud');
  await restart(page);
  await expect(page.getByTestId('sa-start')).toHaveValue('cloud');
  await expect(page.getByTestId('sa-stat').locator('.v')).toHaveText([/54\.26/, /47\.83/, /16\.76/, /26\.93/, /−0\.06/]);
});

test('leaving for a GA problem and coming back works', async ({ page }) => {
  await page.getByTestId('problem-button').click();
  await page.getByRole('menuitemradio', { name: /Goldberg/ }).click();
  await restart(page);
  await expect(page.locator('#gen')).toContainText('Generation 0');
  await expect(page.getByRole('button', { name: /^Micro-step/ })).toBeVisible();
});
