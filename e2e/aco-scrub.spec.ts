import { expect, test, type Page } from '@playwright/test';
import { openAco } from './aco-support';

/** What the panels of the solution, the pheromone and the step show: words and drawings. */
const shown = (page: Page) =>
  page.evaluate(() => {
    // the elements, their attributes in order of name (class names in order too; an empty class is no class) and their text: what is seen, not how Svelte wrote it
    const write = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as Element;
      const value = (a: Attr) => (a.name === 'class' ? a.value.split(/\s+/).filter(Boolean).sort().join(' ') : a.value);
      const attributes = [...el.attributes].filter((a) => !(a.name === 'class' && a.value.trim() === '')).map((a) => `${a.name}="${value(a)}"`).sort().join(' ');
      return `<${el.tagName.toLowerCase()} ${attributes}>${[...el.childNodes].map(write).join('')}</>`;
    };
    return [...document.querySelectorAll('main section.panel:not(.aco-time)')].map(write);
  });

for (const example of ['tsp', 'grid'] as const) {
  test(`stepping back shows exactly what was shown: ${example}`, async ({ page }) => {
    await openAco(page, example);
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    // step by step through the start of iteration 3, and across the stages at its end
    const seen = [await shown(page)];
    for (let k = 0; k < 6; k++) {
      await page.keyboard.press('ArrowRight');
      seen.push(await shown(page));
    }
    for (let k = 0; k < 3; k++) await page.keyboard.press('g');
    for (let k = 0; k < 3; k++) await page.keyboard.press('Shift+ArrowLeft');
    await page.getByRole('slider', { name: /Run history/ }).press('Home');
    await expect(page.locator('#gen')).toContainText('Iteration 0');
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    expect(await shown(page)).toEqual(seen[0]);
    for (let k = 1; k <= 6; k++) {
      await page.keyboard.press('ArrowRight');
      expect(await shown(page), `${k} steps on`).toEqual(seen[k]);
    }
    for (let k = 5; k >= 0; k--) {
      await page.keyboard.press('ArrowLeft');
      expect(await shown(page), `back to ${k} steps on`).toEqual(seen[k]);
    }
  });
}
