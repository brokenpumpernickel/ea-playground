import { expect, test, type Page } from '@playwright/test';
import { openPso, restart } from './pso-support';

/** Controls in the accessibility tree that have no name. */
const unnamed = async (page: Page) => {
  const tree = await page.locator('body').ariaSnapshot();
  return tree.split('\n').filter((line) => /^\s*- (button|textbox|combobox|slider|checkbox|switch|spinbutton|radio|menuitemradio|menuitem|application)(\s+\[[^\]]*\])*:?\s*$/.test(line));
};

test('every control has a name: at the start, mid-iteration and with the drawer', async ({ page }) => {
  await openPso(page);
  expect(await unnamed(page)).toEqual([]);
  await page.keyboard.press('g');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await unnamed(page)).toEqual([]);
  await page.getByRole('button', { name: /Parameters/ }).click();
  expect(await unnamed(page)).toEqual([]);
});

test('the pictures are said in words', async ({ page }) => {
  await openPso(page);
  await page.keyboard.press('g');
  await expect(page.getByTestId('pso-f-chart')).toHaveAccessibleName('f · higher is better: best so far, mean now and mean personal best, iteration by iteration');
  await expect(page.getByTestId('pso-d-chart')).toHaveAccessibleName(/^distance: the spread/);
  await expect(page.getByTestId('pso-landscape-sentence')).toHaveText(/\S/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('pso-focus').locator('svg[role="img"]')).toHaveAccessibleName(/\S/);
});

test('an outcome is said in words, not only by its colour', async ({ page }) => {
  await openPso(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('pso-outcome')).toHaveText(/^(Better|Not better|Outside the bounds)/);
  await expect(page.getByTestId('pso-eval-table')).toBeVisible();
});

test('the whole screen can be worked from the keyboard', async ({ page }) => {
  await openPso(page);
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  // the function list on the screen asks before restarting, and Escape keeps the run
  await page.getByTestId('pso-function').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('reset-notice')).toContainText('restarts the run');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('reset-notice')).toHaveCount(0);
  await expect(page.getByTestId('pso-function')).toHaveValue('two-peaks');
  // a picture of the run over time is a button
  await page.getByTestId('pso-picture').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#gen')).toContainText('Iteration 1 of 100');
  // a preset, from the drawer's button to the confirmation
  await page.locator('#open-params').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).focus();
  await page.keyboard.press('ArrowDown');
  await page.getByTestId('load-preset').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('reset-notice')).toContainText('Two peaks: the ring');
  await restart(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('drawer')).toHaveCount(0);
});

test('a focused control is outlined', async ({ page }) => {
  await openPso(page);
  await page.keyboard.press('g');
  const missing: string[] = [];
  let reached = 0;
  for (let k = 0; k < 40; k++) {
    await page.keyboard.press('Tab');
    const [what, inside, visible] = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      return [`${el.tagName} ${el.getAttribute('class') ?? ''} ${el.textContent?.slice(0, 20)}`, el.closest('main section.panel') !== null, style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0] as const;
    });
    if (inside) reached++;
    if (inside && !visible) missing.push(what);
  }
  expect(reached).toBeGreaterThan(3);
  expect(missing).toEqual([]);
});

test('with reduced motion nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPso(page);
  for (const key of ['ArrowRight', 'ArrowRight', 'Shift+ArrowRight', 'g']) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), key).toBe(0);
  }
});
