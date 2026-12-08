import { expect, test, type Page } from '@playwright/test';
import { openAnneal, restart } from './anneal-support';

/** A place in the data, as a place on the screen. The picture has a border one wide and covers -9 to 109. */
const screenOf = async (page: Page, [x, y]: readonly [number, number]) => {
  const box = (await page.getByTestId('sa-plot').boundingBox())!;
  const scale = box.width / 642;
  return [box.x + (1 + ((x + 9) / 118) * 640) * scale, box.y + (1 + 398 - ((y + 9) / 118) * 398) * scale] as const;
};
const stroke = async (page: Page, points: readonly (readonly [number, number])[]) => {
  await page.mouse.move(...(await screenOf(page, points[0]!)));
  await page.mouse.down();
  for (const point of points.slice(1)) await page.mouse.move(...(await screenOf(page, point)), { steps: 6 });
  await page.mouse.up();
};
const square = [[20, 20], [80, 20], [80, 80], [20, 80], [20, 20]] as const;
const open = async (page: Page) => {
  await page.getByTestId('sa-target').selectOption('draw');
  await expect(page.getByTestId('sa-draw')).toBeVisible();
};
const d = async (page: Page, id: 'sa-shape' | 'sa-asdrawn') => (await page.getByTestId(id).getAttribute('d')) ?? '';
/** The pieces of an outline, as the numbers of their ends. */
const pieces = (path: string) => path.split('M').slice(1).map((piece) => piece.split(/[Lh,]/).slice(0, 4).map(Number));
const use = (page: Page) => page.getByRole('button', { name: 'Use this shape' });

test.beforeEach(async ({ page }) => {
  await openAnneal(page);
});

test('draws with the mouse, where the pointer is', async ({ page }) => {
  await open(page);
  await expect(use(page)).toBeDisabled();
  await expect(page.getByTestId('sa-target')).toBeDisabled();
  await expect(page.getByTestId('sa-start')).toBeDisabled();
  await expect(page.getByTestId('sa-plot')).toHaveCSS('touch-action', 'none');
  await stroke(page, [[10, 30], [90, 70]]);
  await expect(use(page)).toBeEnabled();
  const drawn = pieces(await d(page, 'sa-asdrawn'));
  expect(drawn.length).toBeGreaterThan(5);
  const px = (v: number) => ((v + 9) / 118) * 640;
  const py = (v: number) => 398 - ((v + 9) / 118) * 398;
  expect(drawn[0]![0]).toBeCloseTo(px(10), -0.5);
  expect(drawn[0]![1]).toBeCloseTo(py(30), -0.5);
  expect(drawn.at(-1)![2]).toBeGreaterThan(px(87));
  expect(drawn.at(-1)![3]).toBeLessThan(py(68));
  // moving without the button pressed draws nothing more
  await page.mouse.move(...(await screenOf(page, [20, 90])), { steps: 4 });
  expect(pieces(await d(page, 'sa-asdrawn'))).toHaveLength(drawn.length);
});

test('aims the points at exactly the outline shown, fitted or as drawn', async ({ page }) => {
  await open(page);
  await stroke(page, square);
  const fitted = await d(page, 'sa-shape');
  expect(fitted).not.toBe(await d(page, 'sa-asdrawn'));
  await page.getByRole('checkbox', { name: 'Fit it to the statistics' }).uncheck();
  const unfitted = await d(page, 'sa-shape');
  expect(unfitted).toBe(await d(page, 'sa-asdrawn'));
  await page.getByRole('checkbox', { name: 'Fit it to the statistics' }).check();

  await use(page).click();
  await expect(page.getByTestId('reset-notice')).toContainText('Changing the target restarts the run from block 0.');
  await restart(page);
  await expect(page.getByTestId('sa-draw')).toHaveCount(0);
  await expect(page.getByTestId('sa-target')).toHaveValue('drawing');
  expect(await d(page, 'sa-shape')).toBe(fitted);

  // the same drawing unfitted is another target
  await open(page);
  await page.getByRole('checkbox', { name: 'Fit it to the statistics' }).uncheck();
  await use(page).click();
  await restart(page);
  expect(await d(page, 'sa-shape')).toBe(unfitted);

  // and using what is already running changes nothing
  await open(page);
  await page.keyboard.press('Tab');
  await use(page).click();
  await expect(page.getByTestId('sa-draw')).toHaveCount(0);
  await expect(page.getByTestId('reset-notice')).toHaveCount(0);
});

test('keeps the drawing when the restart is refused, and takes strokes back', async ({ page }) => {
  await open(page);
  await stroke(page, square);
  const one = await d(page, 'sa-asdrawn');
  await stroke(page, [[30, 50], [70, 50]]);
  const two = await d(page, 'sa-asdrawn');
  expect(two.length).toBeGreaterThan(one.length);
  await use(page).click();
  await page.locator('#popover, .dialog, [role=dialog], [role=alertdialog]').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('sa-draw')).toBeVisible();
  expect(await d(page, 'sa-asdrawn')).toBe(two);
  await page.getByRole('button', { name: 'Undo stroke' }).click();
  expect(await d(page, 'sa-asdrawn')).toBe(one);
  await page.getByRole('button', { name: 'Clear' }).click();
  expect(await d(page, 'sa-asdrawn')).toBe('');
  await expect(use(page)).toBeDisabled();
  await page.getByTestId('sa-draw').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('sa-draw')).toHaveCount(0);
  await expect(page.getByTestId('sa-target')).toHaveValue('star');
});

test('can be chosen again after another shape', async ({ page }) => {
  await expect(page.getByTestId('sa-target').locator('option[value=drawing]')).toHaveCount(0);
  await open(page);
  await stroke(page, square);
  const fitted = await d(page, 'sa-shape');
  await use(page).click();
  await restart(page);
  await page.getByTestId('sa-target').selectOption('circle');
  await restart(page);
  await page.getByTestId('sa-target').selectOption('drawing');
  await restart(page);
  expect(await d(page, 'sa-shape')).toBe(fitted);
});

test('stops a run that is playing', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(page.locator('#gen')).toContainText('move');
  await open(page);
  const at = await page.locator('#gen').textContent();
  await page.waitForTimeout(1500);
  expect(await page.locator('#gen').textContent()).toBe(at);
});

test('can be done with the keyboard, which keeps its other uses', async ({ page }) => {
  await open(page);
  const plot = page.getByTestId('sa-plot');
  const pen = page.getByTestId('sa-pen');
  // Tab reaches the picture from the controls above it
  await page.getByTestId('sa-example').focus();
  await page.keyboard.press('Tab');
  await expect(plot).toBeFocused();
  await expect(pen).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(pen).toHaveAttribute('data-x', '54');
  await expect(page.locator('#gen')).toContainText('the start');
  expect(await d(page, 'sa-asdrawn')).toBe('');
  await page.keyboard.press('Space');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect(pen).toHaveAttribute('data-x', '66');
  await expect(pen).toHaveAttribute('data-y', '54');
  expect(pieces(await d(page, 'sa-asdrawn'))).toHaveLength(2);
  // Escape lifts the pen
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowLeft');
  expect(pieces(await d(page, 'sa-asdrawn'))).toHaveLength(2);
  await page.keyboard.press('Backspace');
  expect(await d(page, 'sa-asdrawn')).toBe('');
  await expect(page.locator('#gen')).toContainText('the start');
  // Tab leaves the picture, and the run's keys work as before
  await page.keyboard.press('Tab');
  await expect(page.getByRole('checkbox', { name: 'Fit it to the statistics' })).toBeFocused();
  await page.getByTestId('sa-draw').getByRole('button', { name: 'Cancel' }).click();
  await page.keyboard.press('g');
  await expect(page.locator('#gen')).toContainText('Block 1 of 300');
});

test('fits the panel with every warning at projector size', async ({ page }) => {
  await page.getByRole('button', { name: /Projector/ }).click();
  await open(page);
  await stroke(page, [[5, 5], [25, 5], [25, 25], [5, 5]]);
  await page.getByRole('checkbox', { name: 'Fit it to the statistics' }).uncheck();
  await expect(page.getByTestId('sa-drawnotes').locator('p')).toHaveCount(3);
  const panel = (await page.locator('.sa-solution').boundingBox())!;
  for (const name of ['Undo stroke', 'Clear', 'Use this shape', 'Cancel']) {
    const box = (await page.getByTestId('sa-draw').getByRole('button', { name }).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height);
  }
  const notes = await page.getByTestId('sa-drawnotes').evaluate((el) => [el.scrollHeight, el.clientHeight]);
  expect(notes[0]).toBeLessThanOrEqual(notes[1]!);
  const last = (await page.getByTestId('sa-drawnotes').locator('p').last().boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(panel.y + panel.height - 2);

  // fitted, the line about fitting is there instead of the one about place and size, and fits too
  await page.getByRole('checkbox', { name: 'Fit it to the statistics' }).check();
  await stroke(page, [[10, 10], [90, 90]]);
  await expect(page.getByTestId('sa-drawnotes').locator('p')).toHaveText([/^Fitting matches the data’s average and spread/, /correlation/, /Too slanted/]);
  const fitted = (await page.getByTestId('sa-drawnotes').locator('p').last().boundingBox())!;
  expect(fitted.y + fitted.height).toBeLessThanOrEqual(panel.y + panel.height - 2);
});
