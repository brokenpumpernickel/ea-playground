import { expect, test, type Page } from '@playwright/test';
import { openAnneal } from './anneal-support';

/** What the panels of the solution, the move and the rule show: words and drawings, without Svelte's placeholder comments. */
const shown = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('main section.panel:not(.sa-time)')].map((el) => el.innerHTML.replace(/<!--.*?-->/g, '')));

for (const example of ['landscape', 'tsp', 'datasaurus'] as const) {
  test(`stepping back shows exactly what was shown: ${example}`, async ({ page }) => {
    await openAnneal(page, example);
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    // phase by phase through the first moves of block 3, remembering each position
    const seen = [await shown(page)];
    for (let k = 0; k < 9; k++) {
      await page.keyboard.press('ArrowRight');
      seen.push(await shown(page));
    }
    // go further on, then come back one step at a time
    for (let k = 0; k < 3; k++) await page.keyboard.press('g');
    for (let k = 0; k < 3; k++) await page.keyboard.press('Shift+ArrowLeft');
    await page.getByRole('slider', { name: /Run history/ }).press('Home');
    await expect(page.locator('#gen')).toContainText('Block 0');
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    expect(await shown(page)).toEqual(seen[0]);
    for (let k = 1; k <= 9; k++) {
      await page.keyboard.press('ArrowRight');
      expect(await shown(page), `${k} steps on`).toEqual(seen[k]);
    }
    for (let k = 8; k >= 0; k--) {
      await page.keyboard.press('ArrowLeft');
      expect(await shown(page), `back to ${k} steps on`).toEqual(seen[k]);
    }
  });
}
