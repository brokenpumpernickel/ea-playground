import { expect, test } from '@playwright/test';
import { defaultRun, openCgp } from './cgp-support';

test.beforeEach(async ({ page }) => {
  await openCgp(page);
  await page.getByRole('slider', { name: 'Playback speed' }).fill('3');
  await page.getByRole('button', { name: 'Run until stop' }).click();
  await expect(page.locator('#statusline')).toHaveText('Paused · stop criterion: solved', { timeout: 20000 });
});

test('a frame for the first parent and every improvement, and the engine\'s numbers', async ({ page }) => {
  const run = defaultRun(229);
  const errors = Array.from({ length: 230 }, (_, g) => run.snapshot(g).state.parent.error);
  const improved = errors.flatMap((e, g) => (g === 0 || e < errors[g - 1]! - 1e-9 ? [g] : []));
  const frames = page.getByTestId('cgp-film').locator('.frame');
  await expect(frames).toHaveCount(improved.length);
  expect(await frames.evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-generation'))))).toEqual(improved);
  await expect(page.getByTestId('cgp-overtime-note')).toContainText(`${improved.length - 1} improvements`);
});

test('a frame, a click on the plot and the keyboard go to a generation', async ({ page }) => {
  const gen = page.locator('#gen');
  const frames = page.getByTestId('cgp-film').locator('.frame');
  const second = Number(await frames.nth(1).getAttribute('data-generation'));
  await frames.nth(1).click();
  await expect(gen).toContainText(`Generation ${second}`);
  await expect(frames.nth(1)).toHaveClass(/cur/);
  await page.keyboard.press('ArrowRight');
  await expect(gen).toContainText(`Generation ${Number(await frames.nth(2).getAttribute('data-generation'))}`);
  await expect(frames.nth(2)).toBeFocused();

  const timeline = page.getByTestId('cgp-timeline');
  const box = (await timeline.boundingBox())!;
  await timeline.click({ position: { x: box.width / 2, y: 20 } });
  await expect(gen).toContainText(/Generation 11\d/);
  await expect(page.getByTestId('cgp-who')).toContainText(/generation 11\d/);
  await page.keyboard.press('End');
  await expect(gen).toContainText('Generation 229');
  await page.keyboard.press('Home');
  await expect(gen).toContainText('Generation 0');
  await page.keyboard.press('ArrowRight');
  await expect(gen).toContainText('Generation 1');
  await expect(timeline).toHaveAttribute('aria-valuenow', '1');
  await expect(timeline).toHaveAttribute('aria-valuetext', /^Generation 1, error [\d.]+, in use: n\d+(, n\d+)*\. Over 229 generations the parent improved \d+ times, from error [\d.]+ to error 0\.$/);
});
