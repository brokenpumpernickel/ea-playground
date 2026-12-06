import { expect, test } from '@playwright/test';
import { codeModel } from '../src/ui/cgp/code-model';
import { errorText } from '../src/ui/cgp/lines';
import { defaultRun, openCgp, shape } from './cgp-support';

test.beforeEach(async ({ page }) => {
  await openCgp(page);
});

test('the error and the code are the engine\'s, generation after generation', async ({ page }) => {
  const run = defaultRun(10);
  const lines = () => page.getByTestId('cgp-code').locator('li').evaluateAll((els) => els.map((el) => [el.querySelector('.t')!.textContent, el.getAttribute('data-mark')]));
  for (let g = 1; g <= 10; g++) {
    await page.keyboard.press('g');
    const parent = run.snapshot(g).state.parent;
    await expect(page.getByTestId('cgp-error').locator('b')).toHaveText(errorText(shape, parent.error));
    expect(await lines()).toEqual(codeModel(shape, parent.genes, run.snapshot(g - 1).state.parent.genes).lines.map((l) => [l.text, l.mark]));
  }
});

test('a child\'s curve and error are not shown before it is evaluated', async ({ page }) => {
  await expect(page.getByTestId('curve-program')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('cgp-error').locator('b')).toHaveText('not evaluated yet');
  await expect(page.getByTestId('curve-program')).toHaveCount(0);
  await expect(page.getByTestId('curve-before')).toHaveCount(1);
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('curve-program')).toHaveCount(1);
  await expect(page.getByTestId('cgp-error').locator('b')).toHaveText(/^error /);
});
