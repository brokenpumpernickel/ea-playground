import { expect, test } from '@playwright/test';
import { defaultRun, openCgp } from './cgp-support';

test.beforeEach(async ({ page }) => {
  await openCgp(page);
});

test('the cards fill as the children are made and scored, and the winner is named', async ({ page }) => {
  const cards = page.locator('.cgp-cards .child');
  const states = () => cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-state')));
  expect(await states()).toEqual(['not-made', 'not-made', 'not-made', 'not-made']);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await states()).toEqual(['made', 'not-made', 'not-made', 'not-made']);
  await expect(page.getByTestId('narration')).toContainText('Mutation');
  await expect(page.getByTestId('narration')).toContainText('Child 1 is');
  await page.keyboard.press('g');
  expect(await states()).toEqual(['scored', 'scored', 'scored', 'scored']);
  const run = defaultRun(1);
  const selection = run.events(1).find((e) => e.stage === 'selection')!;
  if (selection.stage !== 'selection') throw new Error('no selection');
  await expect(page.locator('.cgp-cards .child.win')).toHaveCount(selection.accepted ? 1 : 0);
  await expect(page.getByTestId('narration')).toContainText(selection.accepted ? 'replaces' : 'is kept');
});

test('picking a child shows it everywhere; the next step follows the run again', async ({ page }) => {
  await page.keyboard.press('g');
  const second = page.locator('.cgp-cards [data-child="2"]');
  await second.click();
  await expect(page.getByTestId('cgp-who')).toContainText('Child 2 of generation 1');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await second.click();
  await expect(page.getByTestId('cgp-who')).not.toContainText('Child 2 of generation 1 ·');
  await page.locator('.cgp-cards [data-child="3"]').click();
  await expect(page.getByTestId('cgp-who')).toContainText('Child 3 of generation 1');
  await page.keyboard.press('g');
  await expect(page.getByTestId('cgp-who')).toContainText('generation 2');
  await expect(page.locator('.cgp-cards .child[aria-pressed="true"]')).toHaveCount(0);
});
