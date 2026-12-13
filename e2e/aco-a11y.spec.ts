import { expect, test, type Page } from '@playwright/test';
import { openAco, restart } from './aco-support';

/** Controls in the accessibility tree that have no name. */
const unnamed = async (page: Page) => {
  const tree = await page.locator('body').ariaSnapshot();
  return tree.split('\n').filter((line) => /^\s*- (button|textbox|combobox|slider|checkbox|switch|spinbutton|radio|menuitemradio|menuitem|application)(\s+\[[^\]]*\])*:?\s*$/.test(line));
};

for (const example of ['tsp', 'grid'] as const) {
  test(`every control has a name: ${example}, mid-iteration and with the drawer`, async ({ page }) => {
    await openAco(page, example);
    expect(await unnamed(page)).toEqual([]);
    await page.keyboard.press('g');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await unnamed(page)).toEqual([]);
    await page.getByRole('button', { name: /Parameters/ }).click();
    expect(await unnamed(page)).toEqual([]);
  });
}

test('the pictures are said in words', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('g');
  await expect(page.getByTestId('aco-value-chart')).toHaveAccessibleName(/^tour length · shorter is better: best so far [\d,]+ after 1 iterations$/);
  await expect(page.getByTestId('aco-lambda-chart')).toHaveAccessibleName(/^λ-branching: roads per city still in play; 2 = settled on one tour · now [\d.]+$/);
  for (const picture of [page.getByTestId('aco-map-picture'), page.getByTestId('aco-matrix')]) await expect(picture).toHaveAccessibleName(/\S/);
  await openAco(page, 'grid');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('aco-grid')).toHaveAccessibleName(/^Two peaks on a grid of 41 by 41 points, brighter for better, .* Ant 1 has taken x = −?[\d.]+\.$/);
});

test('the chosen city is marked by a sign as well as a colour', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('aco-choice-table').locator('tr.pick')).toContainText('◀');
});

test('the whole screen can be worked from the keyboard', async ({ page }) => {
  await openAco(page);
  await page.keyboard.press('g');
  // a list on the screen asks before restarting, and gives the focus back
  await page.getByTestId('aco-map').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('reset-notice')).toContainText('restarts the run');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('reset-notice')).toHaveCount(0);
  // a picture of the run over time is a button
  await page.getByTestId('aco-picture').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#gen')).toContainText('Iteration 1 of 100');
  // a preset, from the drawer's button to the confirmation
  await page.locator('#open-params').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('drawer').getByLabel('Preset', { exact: true }).focus();
  await page.keyboard.press('ArrowDown');
  await page.getByTestId('load-preset').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('reset-notice')).toContainText('burma14: best so far only');
  await restart(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('drawer')).toHaveCount(0);
});

test('a focused control is outlined', async ({ page }) => {
  await openAco(page);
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

for (const example of ['tsp', 'grid'] as const) {
  test(`with reduced motion nothing moves: ${example}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openAco(page, example);
    for (const key of ['ArrowRight', 'Shift+ArrowRight', 'g']) {
      await page.keyboard.press(key);
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), key).toBe(0);
    }
  });
}
