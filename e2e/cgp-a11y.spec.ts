import { expect, test, type Page } from '@playwright/test';
import { cgpDefaultParams, type CgpSetup } from '../src/engine';
import { encodeConfig } from '../src/ui/run-config';
import { openCgp, url } from './cgp-support';

/** Controls in the accessibility tree that have no name. */
const unnamed = async (page: Page) => {
  const tree = await page.locator('body').ariaSnapshot();
  return tree.split('\n').filter((line) => /^\s*- (button|textbox|combobox|slider|checkbox|switch|spinbutton|radio|menuitemradio|menuitem)(\s+\[[^\]]*\])*:?\s*$/.test(line));
};
const circuit: CgpSetup = { task: 'full-adder', rows: 5, cols: 10, xor: true };

test('every control has a name: formula, circuit, mid-generation, drawer', async ({ page }) => {
  await openCgp(page);
  expect(await unnamed(page)).toEqual([]);
  await page.keyboard.press('ArrowRight');
  expect(await unnamed(page)).toEqual([]);
  await page.getByRole('button', { name: /Parameters/ }).click();
  expect(await unnamed(page)).toEqual([]);
  await page.goto('about:blank');
  await page.goto(url + encodeConfig({ v: 1, problem: 'cgp', setup: circuit, params: { ...cgpDefaultParams, children: 8 }, seed: 5 } as never));
  for (let g = 0; g < 3; g++) await page.keyboard.press('g');
  expect(await unnamed(page)).toEqual([]);
});

test('the pictures are said in words and the numbers are in tables', async ({ page }) => {
  await openCgp(page);
  for (let g = 0; g < 3; g++) await page.keyboard.press('g');
  await expect(page.getByTestId('cgp-graph')).toHaveAttribute('aria-label', /nodes in use$/);
  await expect(page.getByRole('list', { name: 'The program, node by node' }).getByRole('listitem')).toHaveCount(19);
  await expect(page.getByTestId('cgp-curve')).toHaveAttribute('aria-label', /error /);
  await expect(page.getByRole('table', { name: 'The curves at the 21 points' }).getByRole('row')).toHaveCount(22);
  const timeline = page.getByRole('slider', { name: /^The error and the nodes in use by generation/ });
  await expect(timeline).toHaveAttribute('aria-valuetext', /^Generation 3, error [\d.]+, in use: n\d+(, n\d+)*\. Over 3 generations the parent improved/);
  await expect(page.getByRole('toolbar', { name: 'The first parent and every improvement' }).getByRole('button').first()).toHaveAccessibleName(/^Generation 0: error [\d.]+, \d+ nodes? in use$/);
  await expect(page.locator('[data-child="1"]')).toHaveAccessibleName(/^Child 1: \d+ genes? changed, error /);
});

test('the whole screen can be worked from the keyboard', async ({ page }) => {
  await openCgp(page);
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  // a child card
  await page.locator('[data-child="2"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('cgp-who')).toContainText('Child 2');
  // the timeline moves the run
  await page.getByTestId('cgp-timeline').focus();
  await page.keyboard.press('Home');
  await expect(page.getByText('initial program')).toBeVisible();
  // a preset, from the drawer's button to the confirmation
  await page.locator('#open-params').focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Preset').focus();
  await page.keyboard.press('ArrowDown');
  await page.getByTestId('load-preset').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('reset-notice')).toContainText('Drift on: accept equals');
});

test('a focused control is outlined', async ({ page }) => {
  await openCgp(page);
  await page.keyboard.press('g');
  // reach them by Tab, as a keyboard user does
  const outlined: Record<string, boolean> = {};
  for (let k = 0; k < 40; k++) {
    await page.keyboard.press('Tab');
    const [what, visible] = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const style = getComputedStyle(el);
      const kind = el.closest('.cgp-genotype') ? 'genotype' : el.closest('.cgp-film') ? 'film' : el.closest('.cgp-timeline') ? 'timeline' : el.closest('.cgp-cards') ? 'card' : el.closest('.cgp-code') ? 'code' : '';
      return [kind, style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0] as const;
    });
    if (what) outlined[what] = visible;
  }
  expect(outlined).toEqual({ genotype: true, code: true, film: true, timeline: true, card: true });
});

test('with reduced motion nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openCgp(page);
  for (const key of ['ArrowRight', 'Shift+ArrowRight', 'g']) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), key).toBe(0);
  }
});

test('a changed node is told apart by its shape as well as its colour', async ({ page }) => {
  await openCgp(page);
  await page.keyboard.press('g');
  const shapes = await page.locator('[data-child="1"] .cgp-thumb rect').evaluateAll((els) => els.map((el) => [el.classList.contains('c'), Number(el.getAttribute('rx')) > 2]));
  expect(shapes.filter(([changed]) => changed).length).toBeGreaterThan(0);
  expect(shapes.every(([changed, round]) => changed === round)).toBe(true);
});
