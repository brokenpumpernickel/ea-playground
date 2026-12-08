import { expect, test, type Page } from '@playwright/test';
import { openAnneal, restart } from './anneal-support';

/** Controls in the accessibility tree that have no name. */
const unnamed = async (page: Page) => {
  const tree = await page.locator('body').ariaSnapshot();
  return tree.split('\n').filter((line) => /^\s*- (button|textbox|combobox|slider|checkbox|switch|spinbutton|radio|menuitemradio|menuitem|application)(\s+\[[^\]]*\])*:?\s*$/.test(line));
};

for (const example of ['landscape', 'tsp', 'datasaurus'] as const) {
  test(`every control has a name: ${example}, mid-move and with the drawer`, async ({ page }) => {
    await openAnneal(page, example);
    expect(await unnamed(page)).toEqual([]);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('g');
    expect(await unnamed(page)).toEqual([]);
    await page.getByRole('button', { name: /Parameters/ }).click();
    expect(await unnamed(page)).toEqual([]);
  });
}

test('every control has a name while drawing', async ({ page }) => {
  await openAnneal(page);
  await page.getByTestId('sa-target').selectOption('draw');
  expect(await unnamed(page)).toEqual([]);
});

test('the pictures are said in words', async ({ page }) => {
  await openAnneal(page);
  await page.keyboard.press('g');
  await expect(page.getByTestId('sa-plot')).toHaveAccessibleName(/^142 points and, in orange, the shape they aim for\. Average distance to the shape [\d.]+\.$/);
  await openAnneal(page, 'tsp');
  await expect(page.getByTestId('sa-tourmap')).toHaveAccessibleName(/^A tour of 52 cities, [\d,]+ long\./);
  await openAnneal(page, 'landscape');
  for (const name of [/walker/i, /temperature/i]) await expect(page.getByRole('img', { name }).first()).toBeVisible();
});

test('a move’s outcome is said in words, not by colour alone', async ({ page }) => {
  await openAnneal(page);
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('sa-outcome')).toHaveText(/^[✓✗✘✕] /u);
});

test('the whole screen can be worked from the keyboard', async ({ page }) => {
  await openAnneal(page, 'landscape');
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  // a list on the screen asks before restarting, and gives the focus back
  await page.getByTestId('sa-function').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('reset-notice')).toContainText('restarts the run');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('reset-notice')).toHaveCount(0);
  // a preset, from the drawer's button to the confirmation
  await page.locator('#open-params').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).focus();
  await page.keyboard.press('ArrowDown');
  await page.getByTestId('load-preset').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('reset-notice')).toContainText('Two peaks: only better');
  await restart(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('drawer')).toHaveCount(0);
});

test('a focused control is outlined', async ({ page }) => {
  await openAnneal(page);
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

for (const example of ['landscape', 'tsp', 'datasaurus'] as const) {
  test(`with reduced motion nothing moves: ${example}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openAnneal(page, example);
    for (const key of ['ArrowRight', 'Shift+ArrowRight', 'g']) {
      await page.keyboard.press(key);
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), key).toBe(0);
    }
  });
}
