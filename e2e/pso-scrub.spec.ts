import { expect, test, type Page } from '@playwright/test';
import { psoDefaults, psoSetupOf } from '../src/engine';
import { psoConfigOf } from '../src/ui/pso/link';
import { encodeConfig } from '../src/ui/run-config';
import { url } from './pso-support';

/** What the landscape, the particle in focus and the step show: words and drawings. */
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
    return [...document.querySelectorAll('main section.panel:not(.pso-time)')].map(write);
  });

for (const [label, topology, boundary] of [['the swarm, walls that absorb', 'swarm', 'absorb'], ['the ring, flying out, with trails', 'ring', 'fly']] as const) {
  test(`stepping back shows exactly what was shown: ${label}`, async ({ page }) => {
    const setup = { ...psoSetupOf('two-peaks'), particles: 8 };
    await page.goto(url + encodeConfig(psoConfigOf(setup, { ...psoDefaults(setup).params, topology, boundary, inertia: boundary === 'fly' ? 1 : 0.7298 }, 4)));
    await expect(page.getByTestId('problem-button')).toHaveText(/Particle swarm optimisation/);
    if (topology === 'ring') {
      await page.getByTestId('pso-trails').check();
      // the step keys go to the screen, not to the box just ticked
      await page.getByTestId('pso-trails').blur();
    }
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    // every step of iteration 3: entering the moves, 8 moves, entering the evaluation, 8 evaluations, the share
    const steps = 19;
    const seen = [await shown(page)];
    for (let k = 0; k < steps; k++) {
      await page.keyboard.press('ArrowRight');
      seen.push(await shown(page));
    }
    await expect(page.locator('#gen')).toContainText('Iteration 3 of 100 complete');
    for (let k = 0; k < 3; k++) await page.keyboard.press('g');
    await page.getByRole('slider', { name: /Run history/ }).press('Home');
    await expect(page.locator('#gen')).toContainText('Iteration 0');
    await page.keyboard.press('g');
    await page.keyboard.press('g');
    expect(await shown(page)).toEqual(seen[0]);
    for (let k = 1; k <= steps; k++) {
      await page.keyboard.press('ArrowRight');
      expect(await shown(page), `${k} steps on`).toEqual(seen[k]);
    }
    for (let k = steps - 1; k >= 0; k--) {
      await page.keyboard.press('ArrowLeft');
      expect(await shown(page), `back to ${k} steps on`).toEqual(seen[k]);
    }
  });
}
